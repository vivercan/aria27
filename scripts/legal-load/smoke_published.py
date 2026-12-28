"""Read-only production checks using an existing, normally authenticated session.

Exports use fictional test values without saving records or sending any messages.
Cookie values are never printed or included in the report.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import time
import zipfile
import uuid
import xml.etree.ElementTree as ET
from urllib.parse import urlsplit

from pypdf import PdfReader
import requests
from archive import manifest


def authenticated_session(base, cookies):
    """Keep Aurora cookies on its host when downloads redirect to Storage."""
    parsed = urlsplit(base)
    if parsed.scheme != 'https' or not parsed.hostname:
        raise ValueError('Production verification requires an HTTPS origin')
    session = requests.Session()
    for key, value in cookies.items():
        session.cookies.set(key, value, domain=parsed.hostname, path='/', secure=True)
    session.headers.update({'Origin': base, 'User-Agent': 'AuroraRH-LegalVerification/1.0'})
    return session


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', default='https://aurora.jjcrm27.com')
    parser.add_argument('--cookie-file', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--supplement', action='append', type=Path, default=[],
                        help='Check catalogued or evidence-only sources from an intake manifest')
    args = parser.parse_args()
    base = args.base_url.rstrip('/')
    session = authenticated_session(base, json.loads(args.cookie_file.read_text()))
    checks = []
    report = {'base_url': base, 'checked_at': datetime.now(timezone.utc).isoformat(),
              'scope': 'Authenticated production API; no saved test records, no physical device', 'checks': checks}

    def record(name, ok, **evidence):
        checks.append({'name': name, 'ok': bool(ok), **evidence})
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        print(name, 'PASS' if ok else 'FAIL', flush=True)

    def get(path, **params):
        time.sleep(1)
        r = session.get(base + path, params=params, timeout=90)
        r.raise_for_status()
        return r

    def pages(mode):
        rows, offset = [], 0
        while True:
            r = get('/api/aurora/legal', mode=mode, offset=offset)
            data = r.json()
            rows.extend(data['items'])
            if data['next'] is None:
                record(mode + '_pagination', len(rows) == data['total'] == len({x['id'] for x in rows}) and 'no-store' in r.headers.get('Cache-Control', ''),
                       rows=len(rows), total=data['total'], private_cache='no-store' in r.headers.get('Cache-Control', ''))
                return rows
            offset = data['next']

    for path in ['/api/aurora/legal', '/api/aurora/legal/download?kind=document&id=4d2d7009-6b49-52ab-acb3-5767f717c1a1']:
        time.sleep(1)
        r = requests.get(base + path, timeout=45)
        record('unauthenticated_' + path.split('?')[0], r.status_code == 401, status=r.status_code)
    templates = get('/api/aurora/templates').json()
    included, official = templates.get('included', []), templates.get('official', [])
    expected_official = {t['name'] for t in manifest('template_catalog') if t['source_type'] == 'oficial'}
    record('template_catalog', len(included) == 64 and {t['name'] for t in official} == expected_official and len(official) == len(expected_official) and not templates.get('catalog_error') and all(t['review_status'] == 'borrador' for t in included),
           included=len(included), official=len(official), custom_count=templates.get('total'),
           all_drafts=all(t['review_status'] == 'borrador' for t in included))
    docs = pages('documents')
    record('document_provenance', all(d.get('source_url') and len(d.get('content_hash', '')) == 64 and d.get('review_status') == 'no_revisado' for d in docs), count=len(docs))
    for source_manifest in args.supplement:
        for entry in json.loads(source_manifest.read_text(encoding='utf-8')):
            ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'legal_documents|'+entry['url']+'|'+entry['expected_hash']))
            matches=[d for d in docs if d['source_url']==entry['url'] and d['content_hash']==entry['expected_hash']]
            if entry.get('catalog_action')=='evidence_only':
                for path,params in [('/api/aurora/legal',{'mode':'document','id':ident}),
                                    ('/api/aurora/legal/download',{'kind':'document','id':ident})]:
                    time.sleep(1)
                    response=session.get(base+path,params=params,timeout=90)
                    record('excluded_source_'+path,not matches and response.status_code==404,
                           source_url=entry['url'],id=ident,status=response.status_code)
                continue
            record('supplement_catalog',len(matches)==1 and matches[0]['review_status']=='no_revisado',
                   source_url=entry['url'],id=ident,matches=len(matches))
            if len(matches)!=1:continue
            detail=get('/api/aurora/legal',mode='document',id=ident).json()
            expected_index=entry.get('index_articles',True)
            record('supplement_index',(detail['total']>0 if expected_index else detail['total']==0),
                   source_url=entry['url'],id=ident,articles=detail['total'])
            raw=get('/api/aurora/legal/download',kind='document',id=ident)
            digest=hashlib.sha256(raw.content).hexdigest()
            record('supplement_original',digest==entry['expected_hash'],source_url=entry['url'],
                   id=ident,sha256=digest,bytes=len(raw.content),status=raw.status_code)
    for code, expected_count in [('AGU', 2), ('MIC', 2), ('HID', 2), ('MEX', 1)]:
        filtered = get('/api/aurora/legal', mode='documents', jurisdiction='MX-' + code).json()
        record('state_documents_' + code, filtered['total'] == expected_count, count=filtered['total'])
    authorities = pages('authorities')
    entities = {}
    for a in authorities:
        entities.setdefault(a['entity'], set()).add(a['type'])
    record('authority_coverage', len(entities) == 32 and all({'centro_conciliacion', 'tribunal'} <= kinds for kinds in entities.values()) and all(a.get('source_url') for a in authorities),
           entities=len(entities), rows=len(authorities))
    mexico = get('/api/aurora/legal', mode='authorities', entity='Estado de México').json()
    record('authority_estado_de_mexico', mexico['total'] > 0, count=mexico['total'])
    noms = get('/api/aurora/legal', mode='noms').json()['items']
    record('noms', len(noms) == 44 and all(n.get('source_url') and n['review_status'] == 'no_revisado' for n in noms),
           count=len(noms), codes=[n['code'] for n in noms])
    rules = get('/api/aurora/legal', mode='rules').json()
    counts = {k: len(rules[k]) for k in ['salary', 'overtime', 'termination']}
    record('rule_data', counts == {'salary': 2, 'overtime': 4, 'termination': 8}
           and all(r.get('source_url') and r['review_status'] == 'no_revisado' for rows in rules.values() for r in rows), **counts)
    expected = {
        'horas extra 2027': lambda r: r['kind'] == 'horas_extra' and r['title'] == 'Horas extra 2027',
        'NOM-035': lambda r: r['kind'] == 'nom' and 'NOM-035' in r['title'],
        'prima de antigüedad': lambda r: r['kind'] == 'articulo' and r['title'] == 'Ley Federal del Trabajo · Artículo 162',
        'conciliación CDMX': lambda r: r['kind'] == 'autoridad' and 'Ciudad de México' in r['title'],
    }
    for q, predicate in expected.items():
        rows = get('/api/aurora/legal', mode='search', q=q).json()['items']
        matches = [r for r in rows if predicate(r)]
        record('search_' + q, bool(matches), hits=len(rows), expected=[{'title': r['title'], 'source_url': r['source_url']} for r in matches])
    lft = next(d for d in docs if d['source_url'] == 'https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf')
    for number in ['162', '353-Ñ']:
        result = get('/api/aurora/legal', mode='document', id=lft['id'], article=number).json()
        record('article_index_' + number, bool(result['items']) and all(a['article_number'] == number for a in result['items']), count=len(result['items']))
        article = get('/api/aurora/legal', mode='article', id=result['items'][0]['id']).json()['item']
        record('article_text_' + number, bool(article['text']) and article['source_content_hash'] == lft['content_hash'] and article['source_url'] == lft['source_url'], chars=len(article['text']), source_url=article['source_url'])
    html = next(d for d in docs if d['media_type'] == 'text/html')
    for kind, item in [('document', lft), ('document', html), ('template', official[0])]:
        r = get('/api/aurora/legal/download', kind=kind, id=item['id'])
        actual = hashlib.sha256(r.content).hexdigest()
        inert = item is not html or r.headers.get('Content-Type') == 'application/octet-stream'
        original_headers = r.history[0].headers if r.history else r.headers
        record('original_' + item['id'], actual == item['content_hash'] == original_headers.get('X-Content-SHA256') and inert and r.headers.get('Content-Disposition', '').startswith('attachment;'),
               sha256=actual, bytes=len(r.content), source_url=item['source_url'], mime=r.headers.get('Content-Type'))
    chosen = [next(t for t in included if t['base_key'] == key) for key in ['contrato-teletrabajo', 'aviso-privacidad-laboral']]
    for template in chosen:
        for fmt in ['pdf', 'docx']:
            time.sleep(1)
            r = session.post(base + '/api/aurora/templates/export', json={
                'id': template['id'], 'updated_at': template['updated_at'], 'format': fmt, 'values': {}}, timeout=90)
            r.raise_for_status()
            if fmt == 'pdf':
                text = '\n'.join(p.extract_text() or '' for p in PdfReader(io.BytesIO(r.content)).pages)
            else:
                with zipfile.ZipFile(io.BytesIO(r.content)) as z:
                    root = ET.fromstring(z.read('word/document.xml'))
                text = ''.join(n.text or '' for n in root.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t'))
            record('export_' + template['base_key'] + '_' + fmt, 'BORRADOR' in text and template['name'] in text and len(text) > 500,
                   bytes=len(r.content), sha256=hashlib.sha256(r.content).hexdigest(), characters=len(text))
    time.sleep(1)
    stale = session.post(base + '/api/aurora/templates/export', json={
        'id': chosen[0]['id'], 'updated_at': '0' * 64, 'format': 'pdf', 'values': {}}, timeout=45)
    record('stale_version_rejected', stale.status_code == 409, status=stale.status_code)
    time.sleep(1)
    invalid = session.get(base + '/api/aurora/legal/download', params={'kind': 'document', 'id': '../private'}, timeout=45)
    record('invalid_path_rejected', invalid.status_code == 400, status=invalid.status_code)
    report['passed'] = all(c['ok'] for c in checks)
    report['finished_at'] = datetime.now(timezone.utc).isoformat()
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    raise SystemExit(0 if report['passed'] else 1)


if __name__ == '__main__':
    main()
