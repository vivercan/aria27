import copy
from datetime import datetime, timezone
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import Mock, patch
import requests
from archive import sha, write_json
from refresh import RefreshWorker, automatic_entry, discover, due_sources, source_row, public_error
from refresh_fetcher import RefreshFetcher

URL = 'https://www.diputados.gob.mx/LeyesBiblio/pdf/SYNTHETIC.pdf'
ENTRY = {'url': URL, 'title': 'LEY SINTÉTICA', 'jurisdiction': 'MX', 'type': 'ley_federal', 'required_text': ['LEY SINTÉTICA'], 'index_articles': True}
TEXT = 'LEY SINTÉTICA\nArtículo 1.- Derechos de prueba.\nArtículo 2.- Obligaciones de prueba.\n'
DATA = b'%PDF-synthetic-v1'
def metadata(data=DATA): return {'hash': sha(data), 'fetched_at': '2026-12-27T12:00:00Z', 'status_code': 200}


class MemoryClient:
    def __init__(self):
        self.tables = {name: [] for name in ('legal_documents', 'legal_sources', 'legal_articles', 'legal_document_quality')}
        self.events = []; self.objects = {}; self.lease = True; self.fail_articles_once = False
    def rows(self, table, filters=None):
        rows = self.tables[table]
        for key, value in (filters or {}).items():
            if key != 'select' and value.startswith('eq.'): rows = [row for row in rows if str(row.get(key)) == value[3:]]
        return copy.deepcopy(rows)
    def upsert(self, table, rows):
        if table == 'legal_articles' and self.fail_articles_once:
            self.fail_articles_once = False; raise RuntimeError('Supabase synthetic interruption')
        for row in rows:
            if not any(old['source_url'] == row['source_url'] and old['content_hash'] == row['content_hash'] for old in self.tables[table]): self.tables[table].append(copy.deepcopy(row))
    def upload(self, path, data, _mime):
        if path in self.objects and self.objects[path] != data: raise ValueError('Immutable original changed')
        self.objects[path] = data
    def object(self, path): return self.objects[path]
    def rpc(self, name, args):
        if name == 'aurora_legal_refresh_heartbeat': return self.lease
        if name == 'aurora_legal_refresh_record':
            if not self.lease: return False
            if not any(event['p_run_id'] == args['p_run_id'] and event['p_source_id'] == args['p_source_id'] for event in self.events): self.events.append(copy.deepcopy(args))
            return True
        if name == 'aurora_legal_write_quality':
            self.tables['legal_document_quality'].append({'id': args['p_document_id'], 'source_content_hash': args['p_hash'], **args['p_quality']})
            return len(args['p_pages'])
        raise AssertionError(name)


class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.client = MemoryClient(); self.fetcher = Mock(); self.fetcher.fetch.return_value = (DATA, metadata())
        self.source = source_row(ENTRY)
        self.worker = RefreshWorker(self.client, self.fetcher, self.tmp.name, 'run-1', 'owner', time.monotonic() + 100)
        self.extractor = patch('refresh.extract', return_value=(TEXT, False)).start(); self.addCleanup(patch.stopall)
    def test_replay_does_not_duplicate_original_or_rows(self):
        first, _ = self.worker.process(self.source, []); self.worker.run_id = 'run-2'; second, _ = self.worker.process(self.source, [])
        self.assertEqual((first['outcome'], second['outcome']), ('imported', 'unchanged'))
        self.assertEqual(len(self.client.tables['legal_documents']), 1); self.assertEqual(len(self.client.tables['legal_articles']), 2)
        self.assertEqual(len(self.client.objects), 1); self.assertEqual(self.extractor.call_count, 1)
    def test_new_bytes_keep_old_version_and_review(self):
        self.worker.process(self.source, []); original = self.client.tables['legal_documents'][0]
        original['review_status'] = 'revisado_abogado'; original['notes'] = 'Revisión humana conservada'; old = copy.deepcopy(original)
        data = b'%PDF-synthetic-v2'; self.fetcher.fetch.return_value = (data, metadata(data)); self.worker.run_id = 'run-2'
        result, _ = self.worker.process(self.source, [])
        self.assertEqual(result['outcome'], 'imported'); self.assertEqual(self.client.tables['legal_documents'][0], old)
        self.assertEqual(self.client.tables['legal_documents'][1]['review_status'], 'no_revisado'); self.assertFalse(result['legal_change_verified'])
        self.assertEqual(len(self.client.objects), 2)
    def test_reviewed_replay_does_not_write_articles_or_review_metadata(self):
        self.worker.process(self.source, []); self.client.tables['legal_documents'][0]['review_status'] = 'revisado_abogado'
        self.client.tables['legal_articles'][0]['review_status'] = 'revisado_abogado'; before = copy.deepcopy(self.client.tables)
        self.worker.run_id = 'run-2'; result, _ = self.worker.process(self.source, [])
        self.assertEqual(result['outcome'], 'unchanged'); self.assertEqual(self.client.tables, before)
    def test_resume_after_document_insert_repairs_missing_articles(self):
        self.client.fail_articles_once = True; first, _ = self.worker.process(self.source, [])
        self.assertEqual(first['outcome'], 'retry'); self.assertEqual(len(self.client.tables['legal_documents']), 1)
        self.assertEqual(len(self.client.tables['legal_articles']), 0)
        self.worker.run_id = 'run-2'; second, _ = self.worker.process(self.source, [])
        self.assertEqual(second['outcome'], 'unchanged'); self.assertTrue(second['article_index_resumed'])
        self.assertEqual(len(self.client.tables['legal_articles']), 2); self.assertEqual(len(self.client.tables['legal_documents']), 1)
    def test_wrong_document_rejected_before_upload(self):
        self.extractor.return_value = ('Un documento ajeno con Artículo 1.- otro asunto.', False)
        result, _ = self.worker.process(self.source, [])
        self.assertEqual(result['error_code'], 'document_identity_mismatch'); self.assertEqual(self.client.objects, {})
    def test_identical_hash_mirror_preserves_provenance(self):
        self.worker.process(self.source, []); mirror = source_row({**ENTRY, 'url': 'https://www.imss.gob.mx/synthetic.pdf'})
        self.worker.run_id = 'run-2'; result, _ = self.worker.process(mirror, [])
        self.assertEqual(result['alias_of'], URL); self.assertEqual(len(self.client.tables['legal_documents']), 1)
    def test_other_document_hash_does_not_bypass_identity(self):
        self.worker.process(self.source, []); other = source_row({**ENTRY, 'url': 'https://www.imss.gob.mx/synthetic.pdf', 'required_text': ['Another document']})
        result, _ = self.worker.process(other, []); self.assertEqual(result['error_code'], 'document_identity_mismatch')
    def test_retry_limit_and_lease_loss(self):
        self.source['consecutive_failures'] = 7; self.fetcher.fetch.side_effect = requests.Timeout()
        result, _ = self.worker.process(self.source, []); self.assertEqual(result['outcome'], 'blocked'); self.assertEqual(result['error_code'], 'retry_limit_reached')
        self.client.lease = False
        with self.assertRaisesRegex(RuntimeError, 'lease lost'): self.worker.process(self.source, [])
    def test_new_version_does_not_inherit_old_dates(self):
        entry = automatic_entry({**ENTRY, 'published_date': '1950-01-01', 'last_amendment': '2020-01-01', 'expected_hash': 'a' * 64})
        self.assertNotIn('published_date', entry); self.assertNotIn('last_amendment', entry); self.assertNotIn('expected_hash', entry)
    def test_due_filter_preserves_disabled_and_retry_time(self):
        rows = [{**self.source, 'status': 'retry', 'next_attempt_at': '2027-01-01T00:00:00Z'}, {**self.source, 'id': 'disabled', 'enabled': False}, {**self.source, 'id': 'blocked', 'status': 'blocked'}]
        self.assertEqual(due_sources(rows, timestamp=datetime(2026, 12, 27, tzinfo=timezone.utc)), []); self.assertEqual(len(due_sources(rows, force=True)), 1)
    def test_error_does_not_store_raw_body(self):
        self.assertEqual(public_error(RuntimeError('Supabase synthetic secret not for logs')), ('retry', 'archive_transport_failure'))
    def test_pending_original_is_resumed_without_redownload(self):
        digest = sha(DATA); path = f'legal-raw/originals/{digest[:2]}/{digest}.pdf'
        self.client.objects[path] = DATA
        self.source.update(error_code='original_archived_ocr_pending', last_original_hash=digest,
                           last_original_storage_path=path, last_original_archived_at='2026-12-27T12:00:00Z')
        result, _ = self.worker.process(self.source, [])
        self.assertEqual(result['outcome'], 'imported'); self.assertTrue(result['resumed_archived_original'])
        self.fetcher.fetch.assert_not_called()


class FetcherTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup); self.fetcher = RefreshFetcher(self.tmp.name)
        self.fetcher.throttle.wait = Mock(); self.fetcher.session = Mock(); patch('refresh_fetcher.time.sleep').start(); self.addCleanup(patch.stopall)
    def response(self, status=200, data=DATA, headers=None):
        response = Mock(status_code=status, headers=headers or {}); response.iter_content.return_value = [data]
        if status >= 400: response.raise_for_status.side_effect = requests.HTTPError(response=response)
        return response
    def test_cache_checks_network_and_304(self):
        self.fetcher.session.get.side_effect = [self.response(headers={'ETag': 'v1'}), self.response(304)]
        self.fetcher.fetch(URL, pdf=True); data, meta = self.fetcher.fetch(URL, pdf=True)
        self.assertEqual(data, DATA); self.assertEqual(meta['status_code'], 304); self.assertEqual(self.fetcher.session.get.call_count, 2)
        self.assertEqual(self.fetcher.session.get.call_args.kwargs['headers']['If-None-Match'], 'v1')
    def test_tampered_cache_never_satisfies_304(self):
        write_json(Path(self.tmp.name) / (sha(URL.encode()) + '.json'), {'file': sha(DATA) + '.pdf', 'hash': sha(DATA), 'etag': 'v1'})
        (Path(self.tmp.name) / (sha(DATA) + '.pdf')).write_bytes(b'changed'); self.fetcher.session.get.return_value = self.response(304)
        with self.assertRaisesRegex(ValueError, 'verified local'): self.fetcher.fetch(URL, pdf=True)
        self.assertEqual(self.fetcher.session.get.call_args.kwargs['headers'], {})
    def test_unlisted_host_and_redirect_rejected(self):
        with self.assertRaises(ValueError): self.fetcher.fetch('https://evil.example/test.pdf')
        self.fetcher.session.get.assert_not_called(); self.fetcher.session.get.return_value = self.response(302, headers={'Location': 'https://evil.example/file.pdf'})
        with self.assertRaisesRegex(ValueError, 'Redirect host'): self.fetcher.fetch(URL)
        self.assertEqual(self.fetcher.session.get.call_count, 1)
    def test_file_type_and_size_rejected(self):
        self.fetcher.session.get.return_value = self.response(data=b'<html>not pdf</html>')
        with self.assertRaisesRegex(ValueError, 'non-PDF'): self.fetcher.fetch(URL, pdf=True)
        self.fetcher.session.get.return_value = self.response(headers={'Content-Length': str(51 * 1024 * 1024)})
        with self.assertRaisesRegex(ValueError, 'size limit'): self.fetcher.fetch(URL, pdf=True)
        self.assertEqual(list(Path(self.tmp.name).iterdir()), [])
    def test_transient_retries_bounded(self):
        self.fetcher.session.get.side_effect = [self.response(503), self.response(503), self.response(503)]
        with self.assertRaises(requests.HTTPError): self.fetcher.fetch(URL)
        self.assertEqual(self.fetcher.session.get.call_count, 3)
    def test_discovery_scope_and_url_alias(self):
        index = source_row({'url': 'https://www.imss.gob.mx/', 'title': 'index', 'rules': [{'hosts': ['www.imss.gob.mx'], 'path_pattern': r'^/files/manual.*\.pdf$', 'required_text': ['trabajo'], 'fallback_title': 'Manual de trabajo'}]}, 'index')
        body = b'<a href="/files/manual%20nuevo.pdf">Manual nuevo</a><a href="https://evil.example/files/manual.pdf">evil</a><a href="/files/unrelated.pdf">other</a>'
        rows = discover(index, body, self.fetcher, [{'source_url': 'https://www.imss.gob.mx/files/manual nuevo.pdf'}])
        self.assertEqual(len(rows), 1); self.assertEqual(rows[0]['source_url'], 'https://www.imss.gob.mx/files/manual nuevo.pdf')
        with self.assertRaisesRegex(ValueError, 'index yielded'): discover(index, b'<html>changed layout</html>', self.fetcher, [])


if __name__ == '__main__': unittest.main()
