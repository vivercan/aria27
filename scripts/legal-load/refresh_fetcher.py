"""Fresh, bounded conditional requests for the official archive scheduler."""
import json
import re
import time
from urllib.parse import urljoin, urlparse

import requests

from archive import OfficialFetcher, now, sha, write_json


class RefreshFetcher(OfficialFetcher):
    MAX_BYTES = 50 * 1024 * 1024

    def allowed_url(self, url):
        try:
            parsed = urlparse(url)
            return super().allowed_url(url) and parsed.port in (None, 80, 443) and not parsed.fragment
        except ValueError:
            return False

    def fetch(self, url, expected=None, pdf=False):
        if not self.allowed_url(url):
            raise ValueError('Source host not on reviewed official allowlist')
        path = self.directory / (sha(url.encode()) + '.json')
        saved, cached = None, None
        if path.exists():
            candidate = json.loads(path.read_text(encoding='utf-8'))
            name = candidate.get('file', '')
            if re.fullmatch(r'[a-f0-9]{64}\.(pdf|html)', name):
                original = self.directory / name
                if original.exists():
                    data = original.read_bytes()
                    if len(data) <= self.MAX_BYTES and sha(data) == candidate.get('hash'):
                        saved, cached = candidate, data
        headers = {}
        if saved:
            if saved.get('etag'):
                headers['If-None-Match'] = saved['etag']
            if saved.get('last_modified'):
                headers['If-Modified-Since'] = saved['last_modified']
        for attempt in range(3):
            try:
                target = url
                for _ in range(7):
                    if not self.allowed_url(target):
                        raise ValueError('Redirect host not authorized')
                    self.throttle.wait()
                    # Conditional validators belong to the final resource, not
                    # to a different official endpoint in a redirect chain.
                    conditional = headers if saved and target == saved.get('resolved_url', url) else {}
                    response = self.session.get(target, headers=conditional, timeout=(15, 45), allow_redirects=False, stream=True)
                    if response.status_code in (301, 302, 303, 307, 308):
                        target = urljoin(target, response.headers['Location'])
                        response.close()
                        continue
                    break
                else:
                    raise ValueError('Redirect limit')
                try:
                    if response.status_code == 304:
                        if cached is None:
                            raise ValueError('304 without a verified local original')
                        if pdf and not cached.startswith(b'%PDF-'):
                            raise ValueError('Cached original is not PDF')
                        return cached, {**saved, 'checked_at': now(), 'status_code': 304, 'attempts': attempt + 1}
                    response.raise_for_status()
                    if int(response.headers.get('Content-Length') or 0) > self.MAX_BYTES:
                        raise ValueError('Original exceeds archive size limit')
                    chunks, total = [], 0
                    for chunk in response.iter_content(chunk_size=64 * 1024):
                        total += len(chunk)
                        if total > self.MAX_BYTES:
                            raise ValueError('Original exceeds archive size limit')
                        chunks.append(chunk)
                    data = b''.join(chunks)
                    if pdf and not data.startswith(b'%PDF-'):
                        raise ValueError('PDF URL returned non-PDF')
                    if not data or (not data.startswith(b'%PDF-') and re.search(rb'<title>[^<]*(access denied|just a moment|captcha)', data, re.I)):
                        raise ValueError('Empty or access challenge response')
                    digest = sha(data)
                    if expected and digest != expected:
                        raise ValueError('Original digest mismatch')
                    filename = digest + ('.pdf' if data.startswith(b'%PDF-') else '.html')
                    (self.directory / filename).write_bytes(data)
                    metadata = {'url': url, 'resolved_url': target, 'hash': digest, 'file': filename,
                                'fetched_at': now(), 'checked_at': now(), 'status_code': response.status_code,
                                'etag': response.headers.get('ETag'), 'last_modified': response.headers.get('Last-Modified'),
                                'attempts': attempt + 1}
                    write_json(path, metadata)
                    return data, metadata
                finally:
                    response.close()
            except (requests.RequestException, ValueError) as error:
                transient = isinstance(error, requests.RequestException) and (
                    not isinstance(error, requests.HTTPError) or error.response.status_code in (429, 500, 502, 503, 504))
                if not transient or attempt == 2:
                    raise
                time.sleep(2 ** (attempt + 1))
        raise RuntimeError('Fetch retries exhausted')
