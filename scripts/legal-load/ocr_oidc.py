"""OCR-only GitHub worker. No Supabase administrative credential is accepted."""
import argparse
import json
import os
from pathlib import Path
import tempfile
import time
import unicodedata
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
import uuid

import requests
from archive import extract, sha, write_json
from quality import saved_ocr_flags

ENDPOINT = 'https://aurora.jjcrm27.com/api/aurora/legal/ocr-worker'
MAX_ORIGINAL = 16 * 1024 * 1024
MAX_BODY = 3_750_000
BEGIN_BUSY_DELAYS = (30, 60)


class WorkerError(RuntimeError):
    pass


def normalized(text):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFD', text)
                           if not unicodedata.combining(c)).lower().split())


def oidc_token():
    url = os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL', '')
    bearer = os.environ.get('ACTIONS_ID_TOKEN_REQUEST_TOKEN', '')
    parsed = urlsplit(url)
    if (parsed.scheme != 'https' or not parsed.hostname or
            not parsed.hostname.endswith('.actions.githubusercontent.com') or
            parsed.username or parsed.password or parsed.port not in (None, 443) or not bearer):
        raise WorkerError('oidc_not_available')
    query = dict(parse_qsl(parsed.query))
    query['audience'] = ENDPOINT
    target = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode(query), ''))
    try:
        response = requests.get(target, headers={'Authorization': 'Bearer ' + bearer},
                                timeout=(10, 20), allow_redirects=False)
        if response.status_code != 200:
            raise WorkerError('oidc_request_failed')
        token = response.json()['value']
        if not isinstance(token, str) or not token or len(token) > 16000 or '\n' in token:
            raise WorkerError('oidc_request_failed')
        print('::add-mask::' + token, flush=True)
        return token
    except (requests.RequestException, ValueError, KeyError):
        raise WorkerError('oidc_request_failed') from None


class Worker:
    def __init__(self, token_provider=oidc_token, session=None):
        self.token_provider = token_provider
        self.session = session or requests.Session()

    def command(self, name, **data):
        body = json.dumps({'command': name, 'request_id': str(uuid.uuid4()), **data},
                          ensure_ascii=False, separators=(',', ':')).encode()
        if len(body) > MAX_BODY:
            raise WorkerError('result_too_large')
        # One token per command; exact bytes, UUID and token survive transport retries.
        token = self.token_provider()
        for attempt in range(3):
            try:
                response = self.session.post(ENDPOINT, data=body,
                    headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'},
                    timeout=(10, 50), allow_redirects=False)
                if response.status_code in (408, 429, 500, 502, 503, 504) and attempt < 2:
                    time.sleep(2 ** attempt)
                    continue
                if response.status_code != 200:
                    raise WorkerError('worker_request_rejected')
                return response.json()
            except requests.RequestException:
                if attempt == 2:
                    raise WorkerError('worker_transport_failure') from None
                time.sleep(2 ** attempt)
            except ValueError:
                raise WorkerError('worker_response_invalid') from None
        raise WorkerError('worker_transport_failure')


def download_original(source, session=None):
    digest = source['content_hash']
    url = source['download_url']
    parsed = urlsplit(url)
    expected_path = '/storage/v1/object/sign/legal-raw/originals/' + digest[:2] + '/' + digest + '.pdf'
    if (parsed.scheme != 'https' or parsed.hostname != 'yhylkvpynzyorqortbkk.supabase.co' or
            parsed.username or parsed.password or parsed.port not in (None, 443) or
            parsed.path != expected_path or not dict(parse_qsl(parsed.query)).get('token')):
        raise WorkerError('original_integrity_failed')
    try:
        with (session or requests.Session()).get(url, timeout=(10, 60), stream=True, allow_redirects=False) as response:
            if response.status_code != 200:
                raise WorkerError('extraction_failed')
            chunks = []
            size = 0
            started = time.monotonic()
            for chunk in response.iter_content(65536):
                size += len(chunk)
                if size > MAX_ORIGINAL or time.monotonic() - started > 90:
                    raise WorkerError('original_integrity_failed')
                chunks.append(chunk)
        data = b''.join(chunks)
        if not data.startswith(b'%PDF-') or sha(data) != digest:
            raise WorkerError('original_integrity_failed')
        return data
    except requests.RequestException:
        raise WorkerError('extraction_failed') from None


def process(source, directory, budget, downloader=download_original, extractor=extract):
    data = downloader(source)
    text, ocr = extractor(data, directory, max_pages=1500, max_seconds=min(1200, budget))
    flags = saved_ocr_flags(directory, source['content_hash'], text)
    if flags is None or bool(ocr) != any(flags):
        raise WorkerError('extraction_failed')
    required = source.get('required_text')
    if not required or not all(normalized(term) in normalized(text) for term in required):
        raise WorkerError('identity_mismatch')
    return {'source_id': source['id'], 'content_hash': source['content_hash'],
            'full_text': text, 'ocr': bool(ocr), 'pages_ocr': flags}


def run(limit=3, max_seconds=2100, worker=None):
    worker = worker or Worker()
    for attempt in range(len(BEGIN_BUSY_DELAYS) + 1):
        # A confirmed busy response is a new acquisition attempt, so it needs a
        # fresh command UUID/token. Transport retries within command stay exact.
        claim = worker.command('begin')
        claim_attempts = attempt + 1
        if claim.get('claimed') or claim.get('reason') != 'busy':
            break
        if attempt == len(BEGIN_BUSY_DELAYS):
            break
        time.sleep(BEGIN_BUSY_DELAYS[attempt])
    if not claim.get('claimed'):
        return {'status': 'skipped', 'reason': claim.get('reason'),
                'claim_attempts': claim_attempts,
                'busy_retry_exhausted': claim.get('reason') == 'busy',
                'operational_acceptance': False}
    report = {'status': 'running', 'run_id': claim['run_id'], 'results': [],
              'claim_attempts': claim_attempts, 'operational_acceptance': False}
    deadline = time.monotonic() + max_seconds
    interrupted = True
    try:
        with tempfile.TemporaryDirectory(prefix='aurora-legal-ocr-') as directory:
            for _ in range(limit):
                remaining = int(deadline - time.monotonic())
                if remaining < 200:
                    break
                queued = worker.command('next')
                source = queued.get('source')
                if not source:
                    break
                try:
                    payload = process(source, Path(directory), remaining)
                except TimeoutError:
                    result = worker.command('fail', source_id=source['id'], content_hash=source['content_hash'],
                                            error_code='extraction_timeout')
                except WorkerError as error:
                    code = str(error) if str(error) in ('original_integrity_failed', 'identity_mismatch', 'result_too_large') else 'extraction_failed'
                    result = worker.command('fail', source_id=source['id'], content_hash=source['content_hash'], error_code=code)
                except Exception:
                    result = worker.command('fail', source_id=source['id'], content_hash=source['content_hash'], error_code='extraction_failed')
                else:
                    try:
                        result = worker.command('complete', **payload)
                    except WorkerError as error:
                        code = 'result_too_large' if str(error) == 'result_too_large' else 'extraction_failed'
                        # If the commit actually succeeded, the durable checkpoint
                        # returns that result and never overwrites it with a failure.
                        result = worker.command('fail', source_id=source['id'], content_hash=source['content_hash'], error_code=code)
                report['results'].append({'source_id': source['id'], 'content_hash': source['content_hash'], **result})
        interrupted = False
    finally:
        # Durable server counts are authoritative even after an uncertain response.
        finished = worker.command('finish', failed=interrupted)
        report['summary'] = finished.get('summary')
    report['status'] = 'finished'
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--limit', type=int, default=3)
    parser.add_argument('--max-seconds', type=int, default=2100)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--report', type=Path, default=Path('_local/legal-ocr-oidc/report.json'))
    args = parser.parse_args(argv)
    if not 1 <= args.limit <= 20 or not 200 <= args.max_seconds <= 2100:
        parser.error('limit must be 1..20 and max-seconds 200..2100')
    if not args.apply:
        print(json.dumps({'applied': False, 'network_requests': 0, 'mutations': 0}))
    else:
        try:
            result = run(args.limit, args.max_seconds)
        except Exception:
            write_json(args.report, {'status': 'failed', 'error_code': 'worker_failed', 'raw_error_recorded': False})
            print('OCR worker failed; inspect server queue status. Credentials and URLs omitted.')
            return 1
        write_json(args.report, result)
        print(json.dumps({'status': result['status'], 'processed': len(result.get('results', []))}))
        if result.get('busy_retry_exhausted'):
            # The queue was not inspected. Preserve the sanitized report and
            # fail this execution instead of reporting a successful daily poll.
            return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
