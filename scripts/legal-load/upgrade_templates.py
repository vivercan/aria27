"""Append substantive unreviewed drafts; preserve all legacy and prior versions."""
import argparse
import json
import re
import subprocess
import uuid
from pathlib import Path
from archive import Client, ROOT, canonical, manifest, now, sha, split_articles, write_json
from draft_models import MODELS
from verify import check_bodies

def build_record(old, document):
    sections=MODELS[old['template_key']]
    articles=list(dict.fromkeys(a for s in sections for a in s['articles']))
    indexed={a['article_number']:a for a in reversed(split_articles(document)) if a['section']=='principal'}
    citations=[]
    for number in articles:
        a=indexed[number]
        assert document['full_text'][a['char_start']:a['char_end']]==a['text']
        citations.append({'article':number,'quote':a['text'],'char_start':a['char_start'],
                         'char_end':a['char_end'],'source_url':a['source_url'],
                         'source_content_hash':a['source_content_hash']})
    name=old['name'].split(' · ficha')[0]
    law='LFPDPPP' if old['template_key']=='aviso-privacidad-laboral' else 'Ley del INFONAVIT' if old['template_key']=='aviso-infonavit' else 'LFT'
    body=name.upper()+'\n\nBORRADOR PROPIO · NO REVISADO POR ABOGADO\n'+\
        'Completar, verificar los hechos y revisar el régimen aplicable antes de usar o firmar.\n\n'
    for n,s in enumerate(sections,1):
        body+=f"{n}. {s['heading']}\nFundamento: {law}, artículos {', '.join(s['articles'])}.\n{s['text']}\n\n"
    body+='Fuente íntegra: '+old['source_url']+'\n'+\
        'La redacción de este modelo no es el texto de la ley ni un formato oficial.\n'
    if len(body)>40000 or len(set(re.findall(r'\{\{([^{}]+)\}\}',body)))>80:raise ValueError('Exporter limits exceeded')
    if 'Datos y evidencia: {{seccion_' in body:raise ValueError('Preparation fiche remains')
    semantic=sha(canonical({'body':body,'articles':articles,'source_hash':document['content_hash']}).encode())
    return {**{k:v for k,v in old.items() if k!='created_at'},'name':name,'body':body,
            'articles_cited':articles,'fetched_at':now(),'review_status':'no_revisado',
            'notes':'Modelo de redacción propia con campos específicos y fundamento por sección. No es formulario oficial ni ha sido revisado por abogado. Requiere adaptación y revisión para el caso concreto.',
            'evidence':{'purpose':'Modelo documental para completar y revisar; no aprobado para firma.',
                        'model_version':'2026-12-24','model_hash':semantic,'legacy_preserved':False,
                        'sections':[{'heading':s['heading'],'articles':s['articles']} for s in sections],
                        'article_evidence':citations}}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--dry-run',action='store_true');p.add_argument('--resume',action='store_true')
    p.add_argument('--only',choices=['4'],default='4');p.add_argument('--connection-file')
    p.add_argument('--directory',type=Path,required=True);p.add_argument('--apply',action='store_true')
    args=p.parse_args();original=manifest('template_catalog')
    targets=[r for r in original if r['template_key'] in MODELS]
    assert len(targets)==56 and len(MODELS)==28
    if args.dry_run:
        print(json.dumps({'phase':4,'models':28,'files':56,'legacy_unchanged':36,'network_requests':0,'mutations':0}));return 0
    if not args.apply:raise ValueError('Use --apply or --dry-run')
    args.directory.mkdir(parents=True,exist_ok=True);client=Client(args.connection_file)
    docs={}
    for row in targets:
        key=(row['source_url'],row['source_content_hash'])
        if key not in docs:
            found=client.rows('legal_documents',{'source_url':'eq.'+key[0],'content_hash':'eq.'+key[1]})
            if len(found)!=1:raise ValueError('Supporting original not found')
            docs[key]=found[0]
    proposed=[build_record(r,docs[(r['source_url'],r['source_content_hash'])]) for r in targets]
    existing=client.rows('template_catalog')
    existing_models={(r['template_key'],r['format'],r.get('evidence',{}).get('model_hash')):r for r in existing}
    report={'started_at':now(),'phase':4,'success':[],'failures':[]};saved=[]
    for row in proposed:
        try:
            key=(row['template_key'],row['format'],row['evidence']['model_hash'])
            prior=existing_models.get(key)
            if prior:
                if prior['body']!=row['body'] or prior['review_status']!='no_revisado':raise ValueError('Prior model differs or was human-reviewed; no overwrite')
                row=prior;data=client.object(row['file_path'])
            else:
                folder=args.directory/row['evidence']['model_hash'];folder.mkdir(exist_ok=True)
                seed=folder/'record.json';write_json(seed,[row])
                subprocess.run(['node',str(ROOT/'export-templates.mjs'),str(folder),str(seed)],check=True,capture_output=True)
                data=(folder/(row['template_key']+'.'+row['format'])).read_bytes()
                digest=sha(data);row['content_hash']=digest
                row['id']=str(uuid.uuid5(uuid.NAMESPACE_URL,'template_catalog|'+row['source_url']+'|'+digest))
                row['file_path']='legal-raw/templates/'+digest[:2]+'/'+digest+'.'+row['format']
                if not check_bodies(data,row):raise ValueError('Export body mismatch')
                mime='application/pdf' if row['format']=='pdf' else 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                client.upload(row['file_path'],data,mime);client.upsert('template_catalog',[row])
                row=client.rows('template_catalog',{'id':'eq.'+row['id']})[0]
            if sha(data)!=row['content_hash'] or not check_bodies(data,row):raise ValueError('Readback mismatch')
            saved.append(row)
            report['success'].append({'id':row['id'],'template_key':row['template_key'],'format':row['format'],
                                      'hash':row['content_hash'],'resumed':bool(prior),'body_verified':True})
            print(row['template_key'],row['format'],'verified',flush=True)
        except Exception as e:
            error=type(e).__name__+': '+str(e)[:250]
            report['failures'].append({'template_key':row['template_key'],'format':row['format'],'error':error})
            client.log(row['source_url'],4,'draft_upgrade_error',error)
        report['checked_at']=now();write_json(args.directory/'upgrade-report.json',report)
        write_json(args.directory/'records.json',saved)
        (args.directory/'PROGRESS.md').write_text(f"# Fase 4\n\n{len(saved)}/56 archivos comprobados; {len(report['failures'])} fallos.\nTodos no_revisado.\n",encoding='utf-8')
    if not report['failures']:
        bykey={(r['template_key'],r['format']):r for r in saved}
        write_json(ROOT/'manifests/template_catalog.json',[bykey.get((r['template_key'],r['format']),r) for r in original])
    client.log(targets[0]['source_url'],4,'checkpoint',details=report)
    return 1 if report['failures'] else 0

if __name__=='__main__':raise SystemExit(main())
