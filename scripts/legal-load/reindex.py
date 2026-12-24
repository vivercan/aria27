"""Reindex explicitly selected documents, preserving originals and human review."""
import argparse
from pathlib import Path
from archive import Client, split_articles, reconstruction, write_json, ROOT, now, sha


def signature(rows):
    fields = ('id', 'document_id', 'article_number', 'occurrence', 'section',
              'char_start', 'char_end', 'text', 'content_hash', 'source_content_hash',
              'source_url', 'review_status')
    return sorted(tuple(row.get(key) for key in fields) for row in rows)


def prepare(document, previous):
    if document['review_status'] != 'no_revisado' or any(
            row['review_status'] != 'no_revisado' for row in previous):
        raise ValueError('Human-reviewed content cannot be reindexed')
    if not previous:
        raise ValueError('No existing index; use the source manifest to decide whether articles apply')
    rows = split_articles(document)
    if not rows:
        raise ValueError('Empty replacement rejected')
    if document['source_url'].endswith('/LFT.pdf'):
        numbers = {row['article_number'] for row in rows if row['section'] == 'principal'}
        if any(str(n) not in numbers for n in range(1, 1011)) or '353-Ñ' not in numbers:
            raise ValueError('LFT numbering coverage incomplete')
    payload = reconstruction(document, rows)
    if ''.join(row['gap_before'] + row['text'] + row['tail_after'] for row in payload) != document['full_text']:
        raise ValueError('Reconstruction differs from original')
    return rows, payload


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--connection-file')
    p.add_argument('--document-id', action='append', required=True)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument('--dry-run', action='store_true')
    mode.add_argument('--apply', action='store_true')
    p.add_argument('--resume', action='store_true')
    p.add_argument('--directory', type=Path, default=ROOT.parents[1] / '_local/legal-reindex')
    args = p.parse_args()
    client = Client(args.connection_file)
    results = []
    errors = []
    for ident in dict.fromkeys(args.document_id):
        source_url = None
        try:
            docs = client.rows('legal_documents', {'id': 'eq.' + ident})
            if len(docs) != 1:
                raise ValueError('Document not found')
            document = docs[0]
            source_url = document['source_url']
            previous = client.rows('legal_articles', {'document_id': 'eq.' + ident})
            write_json(args.directory / ('before-' + ident + '.json'), previous)
            rows, payload = prepare(document, previous)
            unchanged = signature(previous) == signature(rows)
            result = {'document_id': ident, 'source_url': source_url,
                      'document_hash': document['content_hash'], 'before': len(previous),
                      'after': len(rows), 'applied': args.apply, 'unchanged': unchanged,
                      'checked_at': now(), 'database_readback': False}
            if args.apply and not (args.resume and unchanged):
                if sha(client.object(document['storage_path'])) != document['content_hash']:
                    raise ValueError('Archived original hash differs')
                count = client.rpc('aurora_legal_reindex', {
                    'document': ident, 'expected_hash': document['content_hash'], 'items': payload})
                if count != len(rows):
                    raise ValueError('Reindex count mismatch')
            if args.apply:
                saved = client.rows('legal_articles', {'document_id': 'eq.' + ident})
                original = client.rows('legal_documents', {'id': 'eq.' + ident})[0]
                if original != document or signature(saved) != signature(rows):
                    raise ValueError('Production readback differs')
                reconstruction(document, sorted(saved, key=lambda row: row['char_start']))
                result['database_readback'] = True
                client.log(source_url, 6, 'reindex_verified', details=result,
                           content_hash=document['content_hash'])
            results.append(result)
            print(ident, len(previous), '->', len(rows), 'unchanged' if unchanged else 'changed', flush=True)
        except Exception as exc:
            error = {'document_id': ident, 'source_url': source_url, 'error': str(exc)}
            errors.append(error)
            if args.apply and source_url:
                client.log(source_url, 6, 'reindex_error', error=str(exc), details={'document_id': ident})
            print(ident, str(exc), flush=True)
        write_json(args.directory / 'reindex.json', {'checked_at': now(), 'results': results, 'errors': errors})
    return 1 if errors else 0


if __name__ == '__main__':
    raise SystemExit(main())
