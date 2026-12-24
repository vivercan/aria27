"""Append NOM status versions supported by archived official PLATIICA records."""
import argparse
from datetime import date
from pathlib import Path
import re
import uuid
from archive import Client, ROOT, canonical, manifest, now, sha, write_json


def status_evidence(row, document):
    if row['review_status'] != 'no_revisado' or document['review_status'] != 'no_revisado':
        raise ValueError('Human-reviewed record left untouched')
    expected='https://platiica.economia.gob.mx/normalizacion/'+row['code'].lower()+'/'
    if document['source_url'].lower()!=expected:
        raise ValueError('Official status source does not match NOM code')
    text=document['full_text']
    start=text.find('Clave de la Norma:')
    end=text.find('Información general',start)
    if start<0 or end<=start:raise ValueError('Official principal-information block not found')
    quote=text[start:end].strip()
    code=re.search(r'Clave de la Norma:\s*(NOM-\d{3}-STPS-\d{4})\b',quote)
    status=re.search(r'Estado de la Norma:\s*(Vigente|Cancelada)\s+Fecha de publicación',quote)
    published=re.search(r'Fecha de publicación en el DOF:\s*(\d{1,2})/(\d{1,2})/(\d{4})',quote)
    if not code or code[1]!=row['code'] or not status or not published:
        raise ValueError('NOM identity, status or publication date not explicit')
    dof=date(int(published[3]),int(published[2]),int(published[1])).isoformat()
    if dof!=row['dof_date']:raise ValueError('DOF date differs from existing original; requires source reconciliation')
    state={'Vigente':'vigente','Cancelada':'derogada'}[status[1]]
    ev={'source_url':document['source_url'],'source_hash':document['content_hash'],
        'document_id':document['id'],'quote':quote,'char_start':start,'char_end':start+len(quote),
        'checked_at':document['fetched_at'],'literal_status':status[1],
        'basis':'Estado expresamente declarado por el catálogo oficial PLATIICA; no es revisión de abogado.'}
    if text[ev['char_start']:ev['char_end']]!=quote:raise ValueError('Status quote is not a literal slice')
    return state,ev


def enrich(row,document):
    state,evidence=status_evidence(row,document)
    previous=row.get('evidence',{}).get('status_reference',{})
    if row['status']==state and all(previous.get(k)==evidence[k] for k in ('source_url','source_hash','document_id','quote')):
        return None
    result={k:v for k,v in row.items() if k not in ('created_at','tsv')}
    result.update(status=state,fetched_at=now(),notes=(row.get('notes') or '')+
                  ' Vigencia contrastada con ficha oficial PLATIICA; revisión humana pendiente.')
    result['evidence']={**row.get('evidence',{}),'status_reference':evidence,
                        'status_basis':'Ficha oficial PLATIICA, Secretaría de Economía. Fuente autorizada el 24/12/2026.'}
    stable={k:v for k,v in result.items() if k not in ('id','content_hash','fetched_at')}
    stable['evidence']={**stable['evidence'],'status_reference':{k:v for k,v in evidence.items() if k!='checked_at'}}
    result['content_hash']=sha(canonical(stable).encode())
    result['id']=str(uuid.uuid5(uuid.NAMESPACE_URL,'nom_catalog|'+row['source_url']+'|'+result['content_hash']))
    return result


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--connection-file');p.add_argument('--apply',action='store_true')
    p.add_argument('--dry-run',action='store_true');p.add_argument('--resume',action='store_true')
    p.add_argument('--only',choices=['2'],default='2')
    p.add_argument('--directory',type=Path,default=Path('_local/nom-status'))
    args=p.parse_args();sources=manifest('supplemental-nom-status-20261224')
    if args.dry_run:
        print(canonical({'sources':len(sources),'network_requests':0,'mutations':0}));return 0
    client=Client(args.connection_file)
    current={r['code']:r for r in client.rows('legal_nom_current')}
    changes=[];checks=[];errors=[]
    for entry in sources:
        try:
            docs=client.rows('legal_documents',{'source_url':'eq.'+entry['url']})
            if not docs:raise ValueError('Supporting status original not archived')
            document=max(docs,key=lambda r:r['fetched_at'])
            if sha(client.object(document['storage_path']))!=document['content_hash']:
                raise ValueError('Status original hash differs')
            code=entry['url'].rstrip('/').rsplit('/',1)[1].upper()
            result=enrich(current[code],document)
            if result:
                if args.apply:
                    client.upsert('nom_catalog',[result])
                    saved=client.rows('nom_catalog',{'id':'eq.'+result['id']})[0]
                    if saved['status']!=result['status'] or saved['evidence']!=result['evidence']:
                        raise ValueError('Status readback differs')
                changes.append(result)
            checks.append({'code':code,'changed':bool(result),'source_url':document['source_url'],
                           'source_hash':document['content_hash'],'checked_at':now()})
            print(code,'changed' if result else 'unchanged',flush=True)
        except Exception as exc:
            errors.append({'source_url':entry['url'],'error':str(exc)})
            if args.apply:client.log(entry['url'],2,'nom_status_error',str(exc))
        write_json(args.directory/'rows.json',changes)
        write_json(args.directory/'report.json',{'checked_at':now(),'applied':args.apply,'checks':checks,'changed':len(changes),'errors':errors})
    if args.apply:client.log(sources[0]['url'],2,'checkpoint',details={'status_rows_added':len(changes),'checks':checks,'errors':errors})
    return 1 if errors else 0

if __name__=='__main__':raise SystemExit(main())
