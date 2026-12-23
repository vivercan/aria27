"""Refine NOM catalog fields using literal spans of already archived originals."""
import argparse
import json
from pathlib import Path
import re
import uuid
from archive import Client, canonical, now, sha, write_json

HEADING=re.compile(r'(?m)^[ \t]*(\d+(?:\.\d+)?)[.]?[ \t]+(?:Campo de aplicaci[oó]n|Objetivo y campo de aplicaci[oó]n)[.:]?[ \t]*\r?$')
NEXT=re.compile(r'(?m)^[ \t]*(\d+(?:\.\d+)*)[.]?[ \t]+\S')

def scope_span(text,code=None):
    original=text
    candidates=[]
    for heading in HEADING.finditer(text):
        level=tuple(map(int,heading[1].split('.')));end=len(text)
        for following in NEXT.finditer(text,heading.end()):
            num=tuple(map(int,following[1].split('.')))
            if len(num)<=len(level) and num>level:
                end=following.start();break
        start=heading.end()
        while start<end and text[start].isspace():start+=1
        while end>start and text[end-1].isspace():end-=1
        body=text[start:end]
        if len(body)>=40 and re.search(r'Norma|norma|aplica|establece|rige',body):
            candidates.append((start,end,body))
    distinct={re.sub(r'\s+',' ',r[2]) for r in candidates}
    if not candidates:raise ValueError('No unambiguous field-of-application body')
    if len(distinct)>1 and code:
        # Bundled DOF standards begin after the first operative body. References
        # to a replaced standard in the preamble must not truncate the current one.
        named=list(re.finditer(r'(?mi)^[ \t]*NORMA Oficial Mexicana[ :]*(NOM-\d{3}(?:-\d+)?-STPS-\d{4})',text))
        if named and named[0][1].upper()==code:
            boundary=next((h.start() for h in named if h.start()>candidates[0][1] and h[1].upper()!=code),len(text))
            candidates=[c for c in candidates if c[1]<=boundary]
            distinct={re.sub(r'\s+',' ',r[2]) for r in candidates}
    if len(distinct)>1:raise ValueError('Multiple different application bodies; manual review needed')
    start,end,body=candidates[-1]
    if original[start:end]!=body:raise ValueError('Scope is not an original slice')
    return start,end,body

def enrich(row,document,reference):
    if row['review_status']!='no_revisado':raise ValueError('Human-reviewed NOM left untouched')
    start,end,scope=scope_span(document['full_text'],row['code'])
    evidence={**row['evidence'],'scope_span':{'document_id':document['id'],
        'source_hash':document['content_hash'],'start':start,'end':end,'literal':True}}
    status=row['status'];notes='Ámbito copiado literalmente de la sección operativa; índice de contenido excluido. No revisado por abogado.'
    if row['code'] in ('NOM-113-STPS-2009','NOM-115-STPS-2009','NOM-116-STPS-2009'):
        text=reference['full_text']
        a=text.index('Para la correcta interpretación de esta Norma deben consultarse')
        b=text.index('4. Definiciones',a)
        quote=text[a:b].strip()
        if row['code'] not in quote or 'vigentes, o las que' not in quote:
            raise ValueError('Current-reference evidence not found')
        evidence['status_reference']={'source_url':reference['source_url'],'source_hash':reference['content_hash'],
            'document_id':reference['id'],'quote':quote,'checked_at':now()}
        evidence['status_basis']='NOM-017-STPS-2024, sección 3: referencias expresamente llamadas vigentes, junto con catálogo STPS. No es dictamen jurídico ni acredita inexistencia de cambios posteriores.'
        status='vigente'
        notes+=' Vigencia documental apoyada en referencia expresa de NOM-017-STPS-2024; revisar posibles cambios posteriores.'
    if scope==row.get('scope') and status==row['status']:return None
    result={k:v for k,v in row.items() if k not in ('created_at','tsv')}
    result.update(scope=scope,applies_to=scope,status=status,notes=notes,evidence=evidence,fetched_at=now())
    # Identity is content-derived; observation time does not create a duplicate on resume.
    stable={k:v for k,v in result.items() if k not in ('id','content_hash','fetched_at')}
    stable['evidence']={**evidence}
    if 'status_reference' in stable['evidence']:
        stable['evidence']['status_reference']={k:v for k,v in evidence['status_reference'].items() if k!='checked_at'}
    digest=sha(canonical(stable).encode());result['content_hash']=digest
    result['id']=str(uuid.uuid5(uuid.NAMESPACE_URL,'nom_catalog|'+row['source_url']+'|'+digest))
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--connection-file');p.add_argument('--apply',action='store_true')
    p.add_argument('--dry-run',action='store_true');p.add_argument('--resume',action='store_true');p.add_argument('--only',choices=['2'],default='2')
    p.add_argument('--directory',type=Path,default=Path('_local/nom-refinement'));args=p.parse_args()
    if args.dry_run:print(json.dumps({'network_requests':0,'mutations':0,'phase':2}));return 0
    c=Client(args.connection_file);rows=c.rows('legal_nom_current');docs=c.rows('legal_documents')
    reference=next(d for d in docs if d['source_url']=='https://asinom.stps.gob.mx/upload/nom/.pdf')
    # Read the supporting original again; a catalog assertion must retain an intact source.
    if sha(c.object(reference['storage_path']))!=reference['content_hash']:raise ValueError('Reference original hash differs')
    changes=[];errors=[]
    for row in rows:
        try:
            doc=next(d for d in docs if d['content_hash']==row['source_content_hash'])
            result=enrich(row,doc,reference)
            if result:
                if args.apply:
                    c.upsert('nom_catalog',[result]);saved=c.rows('nom_catalog',{'id':'eq.'+result['id']})[0]
                    if saved['scope']!=doc['full_text'][result['evidence']['scope_span']['start']:result['evidence']['scope_span']['end']]:raise ValueError('Scope readback differs')
                changes.append(result);print(row['code'],len(row.get('scope') or ''),'->',len(result['scope']),result['status'],flush=True)
        except Exception as e:
            errors.append({'code':row['code'],'source_url':row['source_url'],'error':str(e)})
            if args.apply:c.log(row['source_url'],2,'nom_refinement_error',str(e))
    report={'checked_at':now(),'applied':args.apply,'changed':len(changes),'errors':errors,
            'status_changed':[r['code'] for r in changes if 'status_reference' in r['evidence']]}
    write_json(args.directory/'rows.json',changes);write_json(args.directory/'report.json',report)
    if args.apply:c.log(reference['source_url'],2,'checkpoint',details=report)
    print(json.dumps(report,ensure_ascii=False));return 1 if errors else 0

if __name__=='__main__':raise SystemExit(main())
