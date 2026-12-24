"""Negative RPC checks against an existing document; every request must be rejected."""
import argparse
import copy
from pathlib import Path
from archive import Client, now, write_json
from reindex import prepare, signature


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--connection-file');p.add_argument('--document-id',required=True)
    p.add_argument('--output',type=Path,required=True)
    args=p.parse_args();client=Client(args.connection_file)
    document=client.rows('legal_documents',{'id':'eq.'+args.document_id})[0]
    before=client.rows('legal_articles',{'document_id':'eq.'+args.document_id})
    _,items=prepare(document,before)
    base={'document':document['id'],'expected_hash':document['content_hash'],'items':items}
    cases=[]
    for name in ('wrong_hash','empty_array','null_review','null_source','wrong_offset','altered_literal'):
        body=copy.deepcopy(base)
        if name=='wrong_hash':body['expected_hash']='0'*64
        elif name=='empty_array':body['items']=[]
        elif name=='null_review':body['items'][0]['review_status']=None
        elif name=='null_source':body['items'][0]['source_url']=None
        elif name=='wrong_offset':body['items'][0]['char_start']+=1
        else:body['items'][0]['text']='X'+body['items'][0]['text'][1:]
        rejected=False
        try:client.rpc('aurora_legal_reindex',body)
        except RuntimeError as exc:
            if 'code=P0001' not in str(exc):raise
            rejected=True
        after=client.rows('legal_articles',{'document_id':'eq.'+args.document_id})
        unchanged=signature(before)==signature(after)
        result={'name':name,'rejected':rejected,'rows_unchanged':unchanged,'checked_at':now()}
        cases.append(result)
        write_json(args.output,{'document_id':document['id'],'cases':cases})
        if not rejected or not unchanged:raise RuntimeError('RPC rejection or atomicity failed: '+name)
        print(name,'rejected; rows unchanged',flush=True)
    client.log(document['source_url'],6,'reindex_negative_probes',details={'cases':cases},content_hash=document['content_hash'])

if __name__=='__main__':main()
