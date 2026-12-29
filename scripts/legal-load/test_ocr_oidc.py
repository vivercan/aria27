import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from archive import sha, write_json
from ocr_oidc import Worker, WorkerError, download_original, process, run


class Response:
    def __init__(self, status=200, data=None, content=b''):
        self.status_code = status
        self.data = data or {'ok': True}
        self.content = content
    def json(self): return self.data
    def __enter__(self): return self
    def __exit__(self, *args): return False
    def iter_content(self, _size): yield self.content


class Session:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []
    def post(self, *args, **kwargs):
        self.calls.append((args, kwargs))
        return self.responses.pop(0)
    def get(self, *args, **kwargs):
        self.calls.append((args, kwargs))
        return self.responses.pop(0)


def source(data):
    digest = sha(data)
    return {'id': 'synthetic', 'content_hash': digest, 'required_text': ['Seguro social'],
        'download_url': 'https://yhylkvpynzyorqortbkk.supabase.co/storage/v1/object/sign/legal-raw/originals/' +
        digest[:2] + '/' + digest + '.pdf?token=synthetic'}


class OcrWorkerTests(unittest.TestCase):
    @patch('ocr_oidc.time.sleep')
    def test_retries_keep_exact_nonce_body_and_token(self, _sleep):
        session = Session([Response(503), Response()])
        calls = []
        worker = Worker(lambda: calls.append(1) or 'synthetic-token', session)
        self.assertEqual(worker.command('begin'), {'ok': True})
        self.assertEqual(len(calls), 1)
        first, second = [item[1] for item in session.calls]
        self.assertEqual(first['data'], second['data'])
        self.assertEqual(first['headers'], second['headers'])
        self.assertFalse(first['allow_redirects'])
        self.assertNotIn('apikey', first['headers'])

    @patch('ocr_oidc.time.sleep')
    def test_retries_are_bounded(self, _sleep):
        session = Session([Response(503), Response(503), Response(503)])
        with self.assertRaises(WorkerError):
            Worker(lambda: 'synthetic', session).command('begin')
        self.assertEqual(len(session.calls), 3)

    def test_real_conflict_is_not_retried(self):
        session = Session([Response(409)])
        with self.assertRaisesRegex(WorkerError, 'worker_request_rejected'):
            Worker(lambda: 'synthetic', session).command('next')
        self.assertEqual(len(session.calls), 1)

    def test_download_checks_exact_storage_origin_path_and_hash(self):
        data = b'%PDF-synthetic-original'
        item = source(data)
        session = Session([Response(content=data)])
        self.assertEqual(download_original(item, session), data)
        self.assertNotIn('headers', session.calls[0][1])
        with self.assertRaisesRegex(WorkerError, 'original_integrity_failed'):
            download_original(item, Session([Response(content=data + b'changed')]))
        for url in ['https://evil.invalid/cv.pdf', item['download_url'].replace('legal-raw/originals/', 'aurora-rh/')]:
            with self.assertRaisesRegex(WorkerError, 'original_integrity_failed'):
                download_original({**item, 'download_url': url}, Session([]))

    def test_reuses_exact_page_cache_and_expected_identity(self):
        data = b'%PDF-synthetic'
        item = source(data)
        with tempfile.TemporaryDirectory() as directory:
            def extractor(_data, cache, **_kwargs):
                write_json(Path(cache) / item['content_hash'] / '1.json',
                           {'text': 'Seguro social literal', 'ocr': True, 'extractor_version': 3})
                return 'Seguro social literal', True
            result = process(item, Path(directory), 1200, lambda _item: data, extractor)
            self.assertEqual(result['pages_ocr'], [True])
            self.assertEqual(result['full_text'], 'Seguro social literal')
            with self.assertRaisesRegex(WorkerError, 'identity_mismatch'):
                process({**item, 'required_text': ['Institución diferente']}, Path(directory), 1200, lambda _item: data, extractor)

    def test_body_size_limit_precedes_oidc_token_request(self):
        worker = Worker(lambda: self.fail('Oversized output must not request a token'), Session([]))
        with self.assertRaisesRegex(WorkerError, 'result_too_large'):
            worker.command('complete', full_text='X' * 3_750_001)

    def test_interrupted_run_does_not_report_successful_finish(self):
        class FailingWorker:
            def __init__(self): self.calls = []
            def command(self, name, **data):
                self.calls.append((name, data))
                if name == 'begin': return {'claimed': True, 'run_id': 'synthetic'}
                if name == 'next': raise WorkerError('worker_transport_failure')
                if name == 'finish': return {'summary': {'worker_failed': True}}
                raise AssertionError(name)
        worker = FailingWorker()
        with self.assertRaisesRegex(WorkerError, 'worker_transport_failure'):
            run(worker=worker)
        self.assertEqual(worker.calls[-1], ('finish', {'failed': True}))

    @unittest.skipUnless(os.environ.get('AURORA_OCR_REAL_FIXTURE') == '1', 'Synthetic native OCR integration enabled in dedicated CI')
    def test_real_spanish_ocr_of_synthetic_scanned_pdf(self):
        import io
        from PIL import Image, ImageDraw, ImageFont
        image = Image.new('RGB', (1800, 600), 'white')
        font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 70)
        ImageDraw.Draw(image).text((70, 90), 'Seguro social\nDocumento de prueba sintética\nAurora recursos humanos', font=font, fill='black', spacing=25)
        buffer = io.BytesIO()
        image.save(buffer, 'PDF', resolution=150)
        data = buffer.getvalue()
        with tempfile.TemporaryDirectory() as directory:
            result = process(source(data), Path(directory), 1200, lambda _item: data)
        self.assertTrue(result['ocr'])
        self.assertEqual(result['pages_ocr'], [True])
        self.assertIn('seguro social', result['full_text'].lower())
        self.assertEqual(result['content_hash'], sha(data))


if __name__ == '__main__':
    unittest.main()
