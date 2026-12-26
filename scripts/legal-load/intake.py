"""Append explicitly selected official originals. Never rewrites existing content."""
import argparse
import json
import unicodedata
import uuid
from pathlib import Path
from archive import (Client, OfficialFetcher, ROOT, extract, split_articles,
                     reconstruction, sha, now, write_json)

def normalized(text):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFKD',text.casefold())
                            if not unicodedata.combining(c)).split())

def indexed_articles(entry, document):
    """Manuals keep full text without mistaking cited laws for their own articles."""
    return split_articles(document) if entry.get('index_articles', True) else []

def evidence_only(entry):
    action=entry.get('catalog_action','catalog')
    if action not in ('catalog','evidence_only'):
        raise ValueError('Unknown catalog action')
    if action=='evidence_only' and (entry.get('index_articles',True) or not entry.get('notes')):
        raise ValueError('Excluded evidence requires a reason and disabled article indexing')
    return action=='evidence_only'

def records(entry,data,meta,text,ocr):
    """Metadata is explicit; unknown legal dates remain NULL, never inferred."""
    if not text.strip():raise ValueError('Empty extraction')
    for term in entry['required_text']:
        if normalized(term) not in normalized(text):
            raise ValueError('Expected title/content not found in original: '+term)
    for field,quote in entry.get('date_evidence',{}).items():
        if field not in ('published_date','effective_date','last_amendment') or not entry.get(field):
            raise ValueError('Invalid date evidence')
        if normalized(quote) not in normalized(text):raise ValueError('Date quote not in original')
    for field in ('published_date','effective_date','last_amendment'):
        if entry.get(field) and field not in entry.get('date_evidence',{}):
            raise ValueError('Date lacks literal evidence: '+field)
    digest=sha(data);url=entry['url']
    if digest!=meta['hash']:raise ValueError('Original digest mismatch')
    base=dict(source_url=url,fetched_at=meta['fetched_at'],content_hash=digest,
              source_content_hash=digest,jurisdiction=entry['jurisdiction'],
              effective_date=entry.get('effective_date'),last_amendment=entry.get('last_amendment'),
              review_status='no_revisado',notes=entry.get('notes','')+
              ' Copia literal de fuente gubernamental; vigencia y aplicabilidad sujetas a revisión humana.')
    source={**base,'id':str(uuid.uuid5(uuid.NAMESPACE_URL,'legal_sources|'+url+'|'+digest)),
            'name':entry['title'],'type':entry.get('type','ley_estatal'),'url':url,'status':'descargado'}
    pdf=data.startswith(b'%PDF-')
    document={**base,'id':str(uuid.uuid5(uuid.NAMESPACE_URL,'legal_documents|'+url+'|'+digest)),
              'source_id':source['id'],'title':entry['title'],'version':'descarga-'+meta['fetched_at'][:10],
              'published_date':entry.get('published_date'),
              'storage_path':'legal-raw/originals/'+digest[:2]+'/'+digest+('.pdf' if pdf else '.html'),
              'full_text':text,'ocr':ocr,'media_type':'application/pdf' if pdf else 'text/html'}
    articles=indexed_articles(entry,document)
    if entry.get('index_articles',True) and not articles:raise ValueError('No article headings identified')
    reconstruction(document,articles)
    return source,document,articles

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--sources',type=Path,required=True)
    p.add_argument('--directory',type=Path,default=ROOT.parents[1]/'_local/legal-intake')
    p.add_argument('--connection-file')
    p.add_argument('--dry-run',action='store_true')
    p.add_argument('--resume',action='store_true')
    p.add_argument('--only',choices=[str(n) for n in range(1,7)],default='3')
    p.add_argument('--apply',action='store_true',help='Upload verified originals and append rows')
    args=p.parse_args();entries=json.loads(args.sources.read_text(encoding='utf-8'))
    excluded_count=sum(evidence_only(entry) for entry in entries)
    if args.dry_run:
        print(json.dumps({'sources':len(entries),'evidence_only':excluded_count,'phase':int(args.only),'network_requests':0,'mutations':0}));return 0
    args.directory.mkdir(parents=True,exist_ok=True)
    fetcher=OfficialFetcher(args.directory/'raw');client=Client(args.connection_file) if args.apply else None
    report={'started_at':now(),'phase':int(args.only),'applied':bool(client),'success':[],'evidence_only':[],'failures':[]}
    generated={'legal_sources':[],'legal_documents':[]}
    for entry in entries:
        try:
            data,meta=fetcher.fetch(entry['url'],expected=entry.get('expected_hash'),pdf=entry.get('pdf',True))
            text,ocr=extract(data,args.directory/'pages')
            source,document,articles=records(entry,data,meta,text,ocr)
            if evidence_only(entry):
                observation={k:document[k] for k in ('source_url','fetched_at','content_hash','jurisdiction',
                    'effective_date','last_amendment','review_status','storage_path','title','ocr')}
                observation.update(reason=entry['notes'],catalogued=False,database_readback=bool(client))
                if client:
                    client.upload(document['storage_path'],data,document['media_type'])
                    existing=client.rows('fetch_log',{'event':'eq.excluded_source','source_url':'eq.'+entry['url'],
                                                     'content_hash':'eq.'+document['content_hash']})
                    if not existing:
                        client.log(entry['url'],int(args.only),'excluded_source',details=observation,content_hash=meta['hash'],status_code=meta['status_code'])
                report['evidence_only'].append(observation)
                print(entry['jurisdiction'],'original archived; excluded from legal catalog',flush=True)
                continue
            if client:
                existing=client.rows('legal_documents',{'source_url':'eq.'+entry['url'],'content_hash':'eq.'+document['content_hash']})
                if existing:
                    if existing[0]['full_text']!=text:raise ValueError('Extraction differs from existing version; no overwrite permitted')
                    # Replay uses original IDs and does not mutate human review metadata.
                    document=existing[0];articles=indexed_articles(entry,document)
                    if document['review_status']!='no_revisado':raise ValueError('Human-reviewed record left untouched')
                    source=client.rows('legal_sources',{'id':'eq.'+document['source_id']})[0]
                client.upload(document['storage_path'],data,document['media_type'])
                client.upsert('legal_sources',[source]);client.upsert('legal_documents',[document])
                current=client.rows('legal_articles',{'document_id':'eq.'+document['id']}) if existing else []
                if current:
                    # Do not reindex existing extractions through this append-only utility.
                    actual={(a['article_number'],a['occurrence'],a['text']) for a in current}
                    expected={(a['article_number'],a['occurrence'],a['text']) for a in articles}
                    if not actual<=expected:raise ValueError('Existing article index differs; requires separate reindex')
                    if any(a['review_status']!='no_revisado' for a in current):raise ValueError('Human-reviewed articles left untouched')
                current_keys={(a['article_number'],a['occurrence']) for a in current}
                missing=[a for a in articles if (a['article_number'],a['occurrence']) not in current_keys]
                client.upsert('legal_articles',missing)
                saved=client.rows('legal_documents',{'id':'eq.'+document['id']})[0]
                remote=client.rows('legal_articles',{'document_id':'eq.'+document['id']})
                remote.sort(key=lambda x:x['char_start']);reconstruction(saved,remote)
                if saved['full_text']!=text or len(remote)!=len(articles):raise ValueError('Database readback differs')
                client.log(entry['url'],int(args.only),'supplement_import',details={'document_id':document['id'],'articles':len(articles),'readback':True},content_hash=meta['hash'],status_code=meta['status_code'])
            generated['legal_sources'].append(source);generated['legal_documents'].append(document)
            report['success'].append({'url':entry['url'],'id':document['id'],'hash':meta['hash'],
                 'jurisdiction':entry['jurisdiction'],'articles':len(articles),'ocr':ocr,'database_readback':bool(client)})
            print(entry['jurisdiction'],len(articles),'articles',('loaded' if client else 'staged'),flush=True)
        except Exception as e:
            error=str(e)
            if 'Bearer ' in error or 'apikey' in error:error='Transport failure (details suppressed)'
            report['failures'].append({'url':entry['url'],'error':error})
            if client:client.log(entry['url'],int(args.only),'supplement_error',error,
                                 status_code=getattr(getattr(e,'response',None),'status_code',None))
            print(entry.get('jurisdiction','?'),error,flush=True)
        finally:
            report['checked_at']=now();write_json(args.directory/'intake-report.json',report)
            for table,rows in generated.items():write_json(args.directory/(table+'.json'),rows)
            (args.directory/'PROGRESS.md').write_text('# Carga complementaria\n\n'+
                 f"Fase {args.only}: {len(report['success'])} fuentes procesadas; {len(report['evidence_only'])} antecedentes excluidos del catálogo; {len(report['failures'])} fallos.\n\n"+
                 'Todos los registros: no_revisado. '+('Lectura posterior en producción realizada.' if client else 'Sólo archivos locales; sin carga.')+'\n',encoding='utf-8')
    if client:client.log(entries[0]['url'],int(args.only),'checkpoint',details=report)
    return 1 if report['failures'] else 0

if __name__=='__main__':raise SystemExit(main())
