"""Official-source archive; no language model, paid API or local database."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
from urllib.parse import urlparse, urljoin
import uuid
import requests
from bs4 import BeautifulSoup
from pypdf import PdfReader
import pdfplumber

ROOT = Path(__file__).resolve().parent
UA = 'AuroraRH-LegalArchive/1.1 (+https://aurora.jjcrm27.com; official legal archive)'
TABLES = ('legal_sources','legal_documents','legal_articles','nom_catalog','authorities',
          'salary_tables','overtime_rules','template_catalog','termination_rules','fetch_log')
def sha(data):
    return hashlib.sha256(data).hexdigest()
def canonical(value):
    return json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':'))
def write_json(path,value):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
    tmp.replace(path)
def manifest(name):
    return json.loads((ROOT/'manifests'/(name+'.json')).read_text(encoding='utf-8'))
def now():
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).isoformat()
class Throttle:
    def __init__(self): self.last=0.
    def wait(self):
        time.sleep(max(0,1-(time.monotonic()-self.last)))
        self.last=time.monotonic()
class Client:
    def __init__(self,connection=None):
        c=json.loads(Path(connection).read_text(encoding='utf-8')) if connection else {}
        self.url=(c.get('url') or os.environ['SUPABASE_URL']).rstrip('/')
        key=c.get('key') or os.environ['SUPABASE_SERVICE_ROLE_KEY']
        self.session=requests.Session()
        self.session.headers.update({'apikey':key,'Authorization':'Bearer '+key,'User-Agent':UA})
        self.throttle=Throttle()
    def call(self,method,path,**kwargs):
        for attempt in range(3):
            self.throttle.wait()
            try:r=self.session.request(method,self.url+path,timeout=(15,120),**kwargs)
            except requests.RequestException:
                if attempt==2:raise RuntimeError('Supabase transport failure') from None
                time.sleep(2**(attempt+1));continue
            if r.status_code in (429,500,502,503,504) and attempt<2:
                time.sleep(2**(attempt+1));continue
            if not r.ok:
                try:code=r.json().get('code','HTTP')
                except ValueError:code='HTTP'
                raise RuntimeError(f'Supabase HTTP {r.status_code}; code={code}; path={path.split("?")[0]}')
            return r
        raise RuntimeError('Retry limit')
    def rows(self,table,filters=None):
        out=[];offset=0
        while True:
            rows=self.call('GET','/rest/v1/'+table,params={'select':'*','order':'id','limit':200,'offset':offset,**(filters or {})}).json()
            for row in rows:row.pop('tsv',None)
            out.extend(rows)
            if len(rows)<200:return out
            offset+=len(rows)
    def upsert(self,table,rows):
        clean=[{k:v for k,v in x.items() if k not in ('tsv','created_at','gap_before','tail_after')} for x in rows]
        for start in range(0,len(clean),80):
            self.call('POST','/rest/v1/'+table,params={'on_conflict':'source_url,content_hash'},json=clean[start:start+80],
                      headers={'Prefer':'resolution=ignore-duplicates,return=minimal'})
    def rpc(self,name,body=None):return self.call('POST','/rest/v1/rpc/'+name,json=body or {}).json()
    def object(self,path):
        if not path.startswith('legal-raw/'):raise ValueError('Unexpected bucket')
        return self.call('GET','/storage/v1/object/authenticated/'+path).content
    def upload(self,path,data,mime):
        if not path.startswith('legal-raw/'):raise ValueError('Unexpected bucket')
        # Immutable content-addressed names. An existing object must match.
        try:
            old=self.object(path)
        except RuntimeError as e:
            if 'HTTP 404' not in str(e) and 'HTTP 400' not in str(e):raise
        else:
            if sha(old)!=sha(data):raise ValueError('Existing storage object differs')
            return
        self.call('POST','/storage/v1/object/'+path,data=data,headers={'Content-Type':mime,'x-upsert':'false'})
        if sha(self.object(path))!=sha(data):raise ValueError('Storage readback mismatch')
    def log(self,url,phase,event,error=None,details=None,content_hash=None,status_code=None):
        row={'url':url,'source_url':url,'phase':phase,'event':event,'error':error,
             'details':details or {},'fetched_at':now(),'content_hash':content_hash,'status_code':status_code}
        self.call('POST','/rest/v1/fetch_log',json=row,headers={'Prefer':'return=minimal'})
        return row
class OfficialFetcher:
    def __init__(self,directory):
        self.directory=Path(directory);self.directory.mkdir(parents=True,exist_ok=True)
        self.allowed=set(manifest('allowed-hosts'));self.throttle=Throttle()
        self.session=requests.Session();self.session.headers['User-Agent']=UA
    def allowed_url(self,url):
        u=urlparse(url)
        return u.scheme in ('http','https') and not u.username and not u.password and u.hostname in self.allowed
    def fetch(self,url,expected=None,pdf=False):
        if not self.allowed_url(url):raise ValueError('Source host not on reviewed official allowlist')
        meta=self.directory/(sha(url.encode())+'.json')
        if meta.exists():
            saved=json.loads(meta.read_text(encoding='utf-8'))
            p=self.directory/saved['file']
            if p.exists() and sha(p.read_bytes())==saved['hash'] and (not expected or saved['hash']==expected):
                return p.read_bytes(),saved
        for attempt in range(3):
            try:
                target=url
                for _ in range(7):
                    if not self.allowed_url(target):raise ValueError('Redirect host not authorized')
                    self.throttle.wait()
                    r=self.session.get(target,timeout=(15,75),allow_redirects=False)
                    if r.status_code in (301,302,303,307,308):
                        target=urljoin(target,r.headers['Location']);continue
                    break
                else:raise ValueError('Redirect limit')
                r.raise_for_status()
                data=r.content
                if pdf and not data.startswith(b'%PDF-'):raise ValueError('PDF URL returned non-PDF')
                if not data or (not data.startswith(b'%PDF-') and re.search(rb'<title>[^<]*(access denied|just a moment|captcha)',data,re.I)):
                    raise ValueError('Empty or access challenge response')
                digest=sha(data)
                if expected and digest!=expected:raise ValueError('Source changed; metadata must be reviewed before importing a new version')
                ext='pdf' if data.startswith(b'%PDF-') else 'html'
                filename=digest+'.'+ext
                (self.directory/filename).write_bytes(data)
                saved={'url':url,'resolved_url':target,'hash':digest,'file':filename,'fetched_at':now(),'status_code':r.status_code}
                write_json(meta,saved)
                return data,saved
            except (requests.RequestException,ValueError) as e:
                if isinstance(e,ValueError) or (isinstance(e,requests.HTTPError) and e.response.status_code not in (429,500,502,503,504)):
                    raise
                if attempt==2:raise
                time.sleep(2**(attempt+1))
        raise RuntimeError('Fetch retries exhausted')
def extract(data,cache,*,max_pages=1500,max_seconds=None):
    if not data.startswith(b'%PDF-'):
        soup=BeautifulSoup(data,'lxml')
        for tag in soup(['script','style']):tag.decompose()
        return soup.get_text(' ',strip=True),False
    pages=[];ocr=False;digest=sha(data);cache=Path(cache)/digest;cache.mkdir(parents=True,exist_ok=True)
    reader=PdfReader(io.BytesIO(data));started=time.monotonic()
    if len(reader.pages)>max_pages:raise ValueError('PDF page limit exceeded')
    for index,page in enumerate(reader.pages):
        if max_seconds is not None and time.monotonic()-started>max_seconds:
            raise TimeoutError('Extraction time budget exceeded; page cache retained')
        p=cache/(str(index+1)+'.json')
        if p.exists():
            entry=json.loads(p.read_text(encoding='utf-8'))
            if entry.get('extractor_version')==3 and sha(entry['text'].encode())==entry['text_hash']:
                pages.append(entry['text']);ocr=ocr or entry['ocr'];continue
        text=page.extract_text() or ''
        if '\0' in text:
            with pdfplumber.open(io.BytesIO(data)) as pdf:text=pdf.pages[index].extract_text() or ''
        used_ocr=False
        if sum(c.isalnum() for c in text)<100:
            import pytesseract
            from PIL import Image
            with tempfile.TemporaryDirectory() as temporary:
                src=Path(temporary)/'source.pdf';src.write_bytes(data)
                prefix=Path(temporary)/'page'
                subprocess.run(['pdftoppm','-f',str(index+1),'-l',str(index+1),'-r','200','-singlefile','-png',str(src),str(prefix)],check=True,capture_output=True,timeout=90)
                with Image.open(str(prefix)+'.png') as image:
                    text=pytesseract.image_to_string(image,lang='spa',timeout=90)
            used_ocr=True
        if '\0' in text:raise ValueError('NUL remains after alternate extraction')
        write_json(p,{'text':text,'text_hash':sha(text.encode()),'ocr':used_ocr,'extractor_version':3})
        pages.append(text);ocr=ocr or used_ocr
    return '\n\f\n'.join(pages),ocr

# Case-sensitive headers avoid lowercase references inside paragraphs.
LATIN=r'(?:Bis|BIS|bis|Ter|TER|ter|Quáter|QUÁTER|quáter|Quater|QUATER|quater|Quinquies|QUINQUIES|Sexies|SEXIES|Septies|SEPTIES|Octies|OCTIES|Nonies|NONIES|Decies|DECIES)'
NUMERIC=re.compile(r'(?m)^[ \t]*(?:Artículo|Articulo|ARTÍCULO|ARTICULO)[ \t]+(?P<number>\d+)(?:[oº°])?(?P<suffix>(?:[ \t]*-[ \t]*(?:'+LATIN+r'|[A-ZÑ])(?:[ \t]*-[ \t]*\d+)?|[ \t]+'+LATIN+r'))?(?=[ \t]*(?:[.\-:–—]|(?:\d+[ \t]*)?\r?$))')
ORDINAL_UNITS=r'(?:Primero|Segundo|Tercero|Cuarto|Quinto|Sexto|Séptimo|Octavo|Noveno)'
ORDINAL_TENS=r'(?:Décimo|Vigésimo|Trigésimo|Cuadragésimo|Quincuagésimo|Sexagésimo|Septuagésimo|Octogésimo|Nonagésimo)'
ORDINAL=re.compile(r'(?m)^[ \t]*(?:(?:Artículo|Articulo|ARTÍCULO|ARTICULO)[ \t]+)?((?i:Único|'+ORDINAL_TENS+r'(?:[ \t]+'+ORDINAL_UNITS+r')?|'+ORDINAL_UNITS+r'))(?=[ \t]*[.\-:–—])')
TRANSITORY_HEADING=re.compile(r'(?mi)^[ \t]*(?:ART[ÍI]CULOS[ \t]+)?TRANSITORIOS(?:[ \t]+DEL[ \t]+DECRETO\b[^\n]*)?[ \t]*$')
# Only explicitly inspected sources may use words for operative article numbers.
# Keep the printed number (including Bis/Quater), without generating numeric law text.
WORD_HEADER=re.compile(r'(?m)^[ \t]*(?:Artículo|Articulo|ARTÍCULO|ARTICULO)[ \t]+(?P<number>[A-ZÁÉÍÓÚÜÑa-záéíóúüñ]+(?:[ \t]+[A-ZÁÉÍÓÚÜÑa-záéíóúüñ]+){0,5}(?:[ \t]*-[ \t]*'+LATIN+r')?)(?=[ \t]*[.\-:–—])')
def split_articles(doc):
    text=doc['full_text'];trans=TRANSITORY_HEADING.search(text)
    boundary=trans.start() if trans else len(text)
    headers=[]
    for m in NUMERIC.finditer(text):
        line=text[m.start():text.find('\n',m.start()) if '\n' in text[m.start():] else len(text)]
        # Index/table-of-contents entries are not operative article text.
        if re.search(r'\.{3,}\s*\d+\s*$',line):continue
        suffix=m.group('suffix') or ''
        suffix=re.sub(r'\s*-\s*','-',suffix.strip()).title()
        if suffix and not suffix.startswith('-'):suffix=' '+suffix
        # Single-letter suffixes retain legal capitals (including Ñ).
        suffix=re.sub(r'^-([a-zñ])$',lambda x:'-'+x[1].upper(),suffix)
        headers.append((m.start(),m.group('number')+suffix))
    if doc['source_url'] in manifest('word-numbered-sources'):
        headers.extend((m.start(),re.sub(r'\s+',' ',m.group('number')).title())
                       for m in WORD_HEADER.finditer(text) if m.start()<boundary)
    headers.extend((m.start(),m.group(1).title()) for m in ORDINAL.finditer(text) if m.start()>=boundary)
    headers.sort();out=[];seen={}
    for index,(start,number) in enumerate(headers):
        end=headers[index+1][0] if index+1<len(headers) else len(text)
        body=text[start:end];seen[number]=seen.get(number,0)+1
        digest=sha(canonical({'document_hash':doc['content_hash'],'number':number,'occurrence':seen[number],'start':start,'end':end,'text':body}).encode())
        out.append({'id':str(uuid.uuid5(uuid.NAMESPACE_URL,'legal_articles|'+doc['source_url']+'|'+digest)),
            'document_id':doc['id'],'source_url':doc['source_url'],'fetched_at':doc['fetched_at'],
            'content_hash':digest,'source_content_hash':doc['content_hash'],'jurisdiction':doc['jurisdiction'],
            'effective_date':doc['effective_date'],'last_amendment':doc['last_amendment'],'review_status':'no_revisado',
            'notes':'Extracción literal; OCR cuando corresponde. No revisado.',
            'article_number':number,'title':body.strip().split('\n')[0][:250],'text':body,
            'occurrence':seen[number],'section':'principal' if start<boundary else 'historial_o_transitorio',
            'char_start':start,'char_end':end})
    return out
def reconstruction(doc,rows):
    cursor=0;result=[]
    for row in rows:
        if row['char_start']<cursor or doc['full_text'][row['char_start']:row['char_end']]!=row['text']:
            raise ValueError('Article is not an exact ordered source slice')
        result.append({**row,'gap_before':doc['full_text'][cursor:row['char_start']],'tail_after':''})
        cursor=row['char_end']
    if result:result[-1]['tail_after']=doc['full_text'][cursor:]
    return result
