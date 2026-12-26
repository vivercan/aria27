"""Replay the verified source manifest without silently accepting changed legislation."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
from archive import Client, OfficialFetcher, ROOT, manifest, write_json, now, sha, extract
from intake import indexed_articles

def arguments():
    p=argparse.ArgumentParser()
    p.add_argument('--dry-run',action='store_true')
    p.add_argument('--resume',action='store_true')
    p.add_argument('--only',choices=[str(n) for n in range(1,7)]+['all'],default='all')
    p.add_argument('--directory',type=Path,default=ROOT.parents[1]/'_local/legal-load-run')
    p.add_argument('--connection-file',help='Optional private JSON {url,key}, outside the repository')
    return p.parse_args()
def phases_for(args):
    return list(range(1,7)) if args.only=='all' else [int(args.only)]
def clean(row):
    return {k:v for k,v in row.items() if k not in ('tsv','created_at')}
def main():
    args=arguments();phases=phases_for(args);mapping=manifest('phase-map')
    intake_options={r['url']:r for name in ('supplemental-sources-20261222','supplemental-manuals-20261222',
                                         'supplemental-nom-status-20261224','supplemental-states-20261224','supplemental-current-20261224','supplemental-hidalgo-20261224',
                                         'supplemental-phase1-20261225','supplemental-phase2-20261225','supplemental-phase3-20261225',
                                         'supplemental-procedure-20261225','supplemental-state-followup-20261225')
                    for r in manifest(name)}
    seeds={t:manifest(t) for t in ('legal_sources','legal_documents','nom_catalog','authorities',
                                  'salary_tables','overtime_rules','template_catalog','termination_rules')}
    for table,rows in seeds.items():
        for row in rows:
            if not row.get('source_url') or row.get('review_status')!='no_revisado':
                raise ValueError('Missing provenance or attempted automated review status')
    if args.dry_run:
        print(json.dumps({'dry_run':True,'phases':phases,'rows':{t:len(r) for t,r in seeds.items()},
            'database_mutations':0,'network_requests':0},ensure_ascii=False,indent=2));return 0
    args.directory.mkdir(parents=True,exist_ok=True)
    client=Client(args.connection_file);fetcher=OfficialFetcher(args.directory/'raw')
    existing={t:client.rows(t) for t in seeds}
    by_key={t:{(r['source_url'],r['content_hash']):r for r in rows} for t,rows in existing.items()}
    # Existing persisted evidence may be reused, but remote bytes are checked separately in phase 6.
    verified_hashes={r['content_hash'] for r in existing['legal_sources'] if r['status']=='descargado'}
    verified_hashes.update(r['content_hash'] for r in existing['legal_documents'])
    failures=[];checkpoints=[];docs={r['id']:r for r in existing['legal_documents']}
    def fail(url,phase,error):
        message=str(error)
        if 'Bearer ' in message or 'apikey' in message:message='Transport failure (details suppressed)'
        event=client.log(url,phase,'processing_error',message)
        failures.append(event);write_json(args.directory/'failures.json',failures)
    for phase in phases:
        count=0
        if phase in (1,2,3):
            for source in seeds['legal_sources']:
                if mapping.get(source['source_url'],1)!=phase:continue
                try:
                    key=(source['source_url'],source['content_hash'])
                    if args.resume and key in by_key['legal_sources']:continue
                    expected=source.get('source_content_hash') or source['content_hash']
                    data,meta=fetcher.fetch(source['source_url'],expected=expected)
                    row=clean(source);row['fetched_at']=meta['fetched_at']
                    client.upsert('legal_sources',[row]);verified_hashes.add(sha(data));count+=1
                    client.log(source['source_url'],phase,'fetch',details={'status_code':meta['status_code']},content_hash=sha(data))
                except Exception as e:fail(source['source_url'],phase,e)
            for entry in seeds['legal_documents']:
                if mapping.get(entry['source_url'],1)!=phase:continue
                try:
                    key=(entry['source_url'],entry['content_hash'])
                    if args.resume and key in by_key['legal_documents']:
                        docs[entry['id']]=by_key['legal_documents'][key];continue
                    data,meta=fetcher.fetch(entry['source_url'],expected=entry['content_hash'],pdf=entry['media_type']=='application/pdf')
                    text,ocr=extract(data,args.directory/'pages')
                    if not text.strip():raise ValueError('Empty extraction')
                    row={**clean(entry),'full_text':text,'ocr':ocr,'fetched_at':meta['fetched_at']}
                    client.upload(row['storage_path'],data,row['media_type'])
                    client.upsert('legal_documents',[row]);docs[row['id']]=row;verified_hashes.add(row['content_hash'])
                    client.upsert('legal_articles',indexed_articles(intake_options.get(row['source_url'],{}),row));count+=1
                except Exception as e:fail(entry['source_url'],phase,e)
        tables={2:('nom_catalog','salary_tables','overtime_rules'),3:('authorities',),
                4:('template_catalog',),5:('termination_rules',)}.get(phase,())
        for table in tables:
            for record in seeds[table]:
                try:
                    key=(record['source_url'],record['content_hash'])
                    if args.resume and key in by_key[table]:continue
                    if record.get('source_content_hash') not in verified_hashes:
                        raise ValueError('Supporting original not loaded; dependent record skipped')
                    row=clean(record)
                    if table=='template_catalog':
                        if row['source_type']=='oficial':
                            data,_=fetcher.fetch(row['source_url'],expected=row['content_hash'],pdf=True)
                        else:
                            generated=args.directory/'exports'/(row['template_key']+'.'+row['format'])
                            if not generated.exists():
                                subprocess.run(['node',str(ROOT/'export-templates.mjs'),str(args.directory/'exports')],check=True)
                            data=generated.read_bytes()
                            # Binary timestamps can change. A regenerated export is a new immutable version.
                            row['content_hash']=sha(data)
                            import uuid
                            row['id']=str(uuid.uuid5(uuid.NAMESPACE_URL,'template_catalog|'+row['source_url']+'|'+row['content_hash']))
                            row['file_path']='legal-raw/templates/'+row['content_hash'][:2]+'/'+row['content_hash']+'.'+row['format']
                        mime='application/pdf' if row['format']=='pdf' else 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                        client.upload(row['file_path'],data,mime)
                    client.upsert(table,[row]);count+=1
                except Exception as e:fail(record['source_url'],phase,e)
        if phase==6:
            from verify import verify
            try:
                result=verify(client,args.directory)
                write_json(args.directory/'verification.json',result)
                count=result['counts']['documents']
                if not result['technical_checks_passed']:
                    fail('https://www.diputados.gob.mx/LeyesBiblio/',phase,'Technical verification incomplete; inspect verification.json')
            except Exception as e:fail('https://www.diputados.gob.mx/LeyesBiblio/',phase,e)
        event=client.log('https://www.diputados.gob.mx/LeyesBiblio/',phase,'checkpoint',
            details={'records_written':count,'failure_events':len(failures),'resume':args.resume,'checked_at':now()})
        checkpoints.append(event)
        write_json(args.directory/'checkpoints.json',checkpoints)
        progress='# AURORA RH · avance de carga\n\n'
        progress+='Estado de revisión: no_revisado. Los errores no se convierten en éxitos.\n\n'
        progress+='| Fase | Registros escritos | Fallos acumulados | Fecha |\n|---|---:|---:|---|\n'
        progress+=''.join(f"| {x['phase']} | {x['details']['records_written']} | {x['details']['failure_events']} | {x['fetched_at']} |\n" for x in checkpoints)
        (args.directory/'PROGRESS.md').write_text(progress,encoding='utf-8')
        print('phase',phase,'written',count,'failures',len(failures),flush=True)
    return 1 if failures else 0
if __name__=='__main__':sys.exit(main())
