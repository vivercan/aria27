"""Explicit atomic article reindex; requires the pending linear RPC migration."""
import argparse
from pathlib import Path
from archive import Client, split_articles, reconstruction, write_json, ROOT, now
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--connection-file');p.add_argument('--dry-run',action='store_true')
    p.add_argument('--resume',action='store_true')
    p.add_argument('--directory',type=Path,default=ROOT.parents[1]/'_local/legal-load-run')
    a=p.parse_args();c=Client(a.connection_file);results=[]
    docs=c.rows('legal_documents')
    for doc in docs:
        rows=split_articles(doc)
        if not rows:continue
        old=c.rows('legal_articles',{'document_id':'eq.'+doc['id']})
        expected=[(x['article_number'],x['char_start'],x['char_end'],x['text']) for x in rows]
        actual=sorted([(x['article_number'],x['char_start'],x['char_end'],x['text']) for x in old],key=lambda x:x[1])
        if a.resume and expected==actual:continue
        if doc['source_url'].endswith('/LFT.pdf'):
            numbers={r['article_number'] for r in rows if r['section']=='principal'}
            missing=[str(n) for n in range(1,1011) if str(n) not in numbers]
            if missing or '353-Ñ' not in numbers:raise ValueError('LFT numbering coverage incomplete')
        payload=reconstruction(doc,rows)
        if not a.dry_run:
            n=c.rpc('aurora_legal_reindex',{'document':doc['id'],'expected_hash':doc['content_hash'],'items':payload})
            if n!=len(rows):raise ValueError('Reindex count mismatch')
        results.append({'document_id':doc['id'],'source_url':doc['source_url'],'before':len(old),'after':len(rows),'dry_run':a.dry_run,'checked_at':now()})
        write_json(a.directory/'reindex.json',results)
    print('documents',len(results),'dry_run',a.dry_run)
if __name__=='__main__':main()
