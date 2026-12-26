"""Read actual production rows and object bytes. Missing checks never count as passes."""
import io
import json
from pathlib import Path
import re
import zipfile
import xml.etree.ElementTree as ET
from pypdf import PdfReader
from archive import TABLES, sha, now, write_json
def compact(text):return re.sub(r'\s+','',text)
def check_bodies(data,record):
    if record['format']=='pdf':
        text='\n'.join(page.extract_text() or '' for page in PdfReader(io.BytesIO(data)).pages)
        text=re.sub(r'AURORA RH\s*·\s*INGENIO CON ALAS','',text)
        text=re.sub(r'Página \d+ de \d+','',text)
    else:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            xml=ET.fromstring(z.read('word/document.xml'))
        text=''.join(n.text or '' for n in xml.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t'))
    normalized=compact(text)
    return all(compact(line) in normalized for line in record['body'].splitlines() if line.strip())
def verify(client,directory):
    directory=Path(directory);tables={}
    for table in TABLES:
        tables[table]=client.rows(table)
        write_json(directory/'snapshot'/(table+'.json'),tables[table])
    docs={r['id']:r for r in tables['legal_documents']}
    mismatches=[]
    for a in tables['legal_articles']:
        d=docs.get(a['document_id'])
        if not d or d['full_text'][a['char_start']:a['char_end']]!=a['text'] or d['content_hash']!=a['source_content_hash'] or d['source_url']!=a['source_url']:
            mismatches.append(a['id'])
    objects={}
    for d in docs.values():objects[d['storage_path']]=d['content_hash']
    for t in tables['template_catalog']:
        if t['file_path'] in objects and objects[t['file_path']]!=t['content_hash']:raise ValueError('Object path/hash conflict')
        objects[t['file_path']]=t['content_hash']
    # Excluded proposals are archived only as evidence, never in the searchable catalog.
    for event in tables['fetch_log']:
        if event.get('event')!='excluded_source':continue
        detail=event.get('details') or {};path=detail.get('storage_path')
        if not path or not path.startswith('legal-raw/') or detail.get('content_hash')!=event.get('content_hash'):
            raise ValueError('Excluded source lacks traceable original')
        if path in objects and objects[path]!=event['content_hash']:raise ValueError('Observation path/hash conflict')
        objects[path]=event['content_hash']
    storage=[];cached={};objectdir=directory/'readback';objectdir.mkdir(parents=True,exist_ok=True)
    # Every invocation GETs every object; cached local files do not count as fresh production proof.
    for path,expected in objects.items():
        try:
            data=client.object(path);actual=sha(data)
            local=objectdir/(expected+'.'+path.rsplit('.',1)[-1]);local.write_bytes(data);cached[path]=local
            storage.append({'path':path,'expected_hash':expected,'actual_hash':actual,'ok':actual==expected,'checked_at':now()})
        except Exception as e:storage.append({'path':path,'expected_hash':expected,'ok':False,'error':str(e)})
        write_json(directory/'storage-readback.json',storage)
    body_checks=[]
    for t in tables['template_catalog']:
        if t['source_type']!='borrador':continue
        passed=t['file_path'] in cached and check_bodies(cached[t['file_path']].read_bytes(),t)
        body_checks.append({'id':t['id'],'template_key':t['template_key'],'format':t['format'],'ok':passed})
    by_source={(d['source_url'],d['content_hash']):d for d in docs.values()}
    citation_checks=[]
    for t in tables['template_catalog']+tables['termination_rules']:
        for ev in t.get('evidence',{}).get('article_evidence',[]):
            d=by_source.get((ev['source_url'],ev['source_content_hash']))
            ok=bool(d and d['full_text'][ev['char_start']:ev['char_end']]==ev['quote'])
            citation_checks.append({'record':t['id'],'article':ev['article'],'ok':ok})
    searches=[]
    for q in ('horas extra 2027','NOM-035','prima de antigüedad','conciliación CDMX'):
        rows=client.rpc('aurora_legal_search',{'q':q,'take':100})
        expected=any((q=='horas extra 2027' and r['kind']=='horas_extra' and r['title']=='Horas extra 2027') or
                     (q=='NOM-035' and r['kind']=='nom' and 'NOM-035' in r['title']) or
                     (q=='prima de antigüedad' and r['kind']=='articulo' and r['title']=='Ley Federal del Trabajo · Artículo 162') or
                     (q=='conciliación CDMX' and r['kind']=='autoridad' and 'Ciudad de México' in r['title']) for r in rows)
        searches.append({'query':q,'hits':len(rows),'expected_result':expected,'checked_at':now()})
    entities={}
    for a in tables['authorities']:
        e=entities.setdefault(a['entity'],{})
        e[a['type']]=e.get(a['type'],0)+1
    all_rows=[r for t,rows in tables.items() if t!='fetch_log' for r in rows]
    no_source=sum(not r.get('source_url') for r in all_rows)
    bad_hash=sum(not re.fullmatch('[0-9a-f]{64}',r.get('content_hash','')) for r in all_rows)
    reviewed=sum(r['review_status']!='no_revisado' for r in all_rows)
    lft=next(d for d in docs.values() if d['source_url']=='https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf')
    numbers={a['article_number'] for a in tables['legal_articles'] if a['document_id']==lft['id'] and a['section']=='principal'}
    missing=[n for n in range(1,1011) if str(n) not in numbers]
    current_nom=client.rows('legal_nom_current')
    pending_nom=[r['code'] for r in current_nom if r['status']=='vigencia_no_confirmada']
    nom_scope_checks=[]
    for row in current_nom:
        ev=row.get('evidence',{}).get('scope_span',{})
        d=docs.get(ev.get('document_id'))
        ok=bool(d and d['content_hash']==ev.get('source_hash') and
                d['full_text'][ev['start']:ev['end']]==row.get('scope')==row.get('applies_to'))
        ref=row.get('evidence',{}).get('status_reference')
        reference_ok=None
        if ref:
            original=docs.get(ref.get('document_id'))
            reference_ok=bool(original and original['content_hash']==ref.get('source_hash') and
                              original['source_url']==ref.get('source_url') and ref.get('quote') and
                              ref['quote'] in original['full_text'])
        nom_scope_checks.append({'code':row['code'],'status':row['status'],'scope_ok':ok,
                                 'status_reference_ok':reference_ok})
    counts={t:len(rows) for t,rows in tables.items()}
    counts['documents']=len(docs);counts['template_keys']=len({t['template_key'] for t in tables['template_catalog']})
    result={'checked_at':now(),'counts':counts,'missing_source_url':no_source,'invalid_hash':bad_hash,'reviewed_rows':reviewed,
        'article_substring_mismatches':mismatches,'lft_missing_numeric_articles':missing,'lft_353_enye_present':'353-Ñ' in numbers,
        'storage':storage,'template_bodies':body_checks,'citations':citation_checks,'searches':searches,'entities':entities,
        'nom_status_pending':pending_nom,'nom_scope_checks':nom_scope_checks,
        'all_raw_objects_read_back':len(storage)==len(objects) and all(s['ok'] for s in storage)}
    result['technical_checks_passed']=(no_source==bad_hash==reviewed==0 and not mismatches and not missing and '353-Ñ' in numbers and
        result['all_raw_objects_read_back'] and all(x['ok'] for x in body_checks+citation_checks) and all(x['expected_result'] for x in searches) and
        all(x['scope_ok'] and x['status_reference_ok'] is not False for x in nom_scope_checks) and
        len(entities)==32 and all(e.get('centro_conciliacion') and e.get('tribunal') for e in entities.values()))
    result['all_acceptance_criteria_met']=False # State currency and an official blank CFCRL form are not inferred from technical checks.
    write_json(directory/'verification.json',result)
    return result
