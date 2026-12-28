"""Scheduled ingestion of explicitly monitored public official sources.

Fresh downloads, immutable originals, bounded retries, database lease, durable
per-source checkpoints and derived extraction diagnostics. No legal approval.
"""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import time
from urllib.parse import unquote, urldefrag, urljoin, urlparse
import uuid

from bs4 import BeautifulSoup
import requests

from archive import Client, ROOT, extract, now, reconstruction, sha, write_json
from intake import indexed_articles, records, normalized
from quality import ANALYZER_VERSION, save_quality
from metadata import complete_metadata
from refresh_fetcher import RefreshFetcher

CONFIG = ROOT / 'manifests/refresh-sources.json'
AUTOMATIC_NOTE = ('Versión capturada automáticamente desde una fuente oficial monitoreada. '
                  'Un cambio de bytes no acredita una reforma ni vigencia. '
                  'Las fechas jurídicas quedan sin determinar hasta revisión de evidencia; '
                  'se conservan los originales anteriores.')


def comparable_url(url):
    parsed = urlparse(url)
    return (parsed.scheme.lower(), parsed.netloc.lower(), unquote(parsed.path), parsed.query)


def source_row(entry, kind='document', origin_url=None):
    url = entry['url']
    return {'id': str(uuid.uuid5(uuid.NAMESPACE_URL, 'legal_refresh_sources|' + url)),
            'source_url': url, 'title': entry['title'], 'agency': entry.get('agency', ''),
            'jurisdiction': entry.get('jurisdiction', 'MX'), 'kind': kind,
            'config': entry, 'origin_url': origin_url or entry.get('discovery_url'), 'enabled': True}


def register_sources(client, rows):
    inserted = []
    for start in range(0, len(rows), 50):
        inserted.extend(client.call('POST', '/rest/v1/legal_refresh_sources',
                                   params={'on_conflict': 'source_url'}, json=rows[start:start + 50],
                                   headers={'Prefer': 'resolution=ignore-duplicates,return=representation'}).json())
    return inserted


def seed_registry(client, config):
    entries = [source_row(entry) for entry in config['documents']]
    entries += [source_row(entry, 'index') for entry in config['indexes']]
    return register_sources(client, entries)


def automatic_entry(config, url=None):
    """Never copy dates/approval/edition claims from an older source version."""
    if config.get('catalog_action', 'catalog') != 'catalog':
        raise ValueError('Excluded evidence cannot become a scheduled legal source')
    if not config.get('required_text') or not all(isinstance(s, str) and s.strip() for s in config['required_text']):
        raise ValueError('An explicit document identity check is required')
    return {'url': url or config['url'], 'title': config['title'],
            'jurisdiction': config.get('jurisdiction', 'MX'), 'type': config.get('type', 'documento_oficial'),
            'index_articles': config.get('index_articles', True), 'pdf': config.get('pdf', True),
            'required_text': config['required_text'], 'notes': AUTOMATIC_NOTE}


def discover(index, data, fetcher, existing):
    """Only reviewed link scopes can add sources; no arbitrary crawler follows."""
    soup = BeautifulSoup(data, 'lxml')
    known = {comparable_url(row['source_url']): row['source_url'] for row in existing}
    found = {}
    config = index['config']
    for link in soup.select('a[href]'):
        href = link.get('href', '')
        if not isinstance(href, str):
            continue
        url = urldefrag(urljoin(index['source_url'], href))[0]
        if not fetcher.allowed_url(url):
            continue
        parsed = urlparse(url)
        if parsed.query or not unquote(parsed.path).lower().endswith('.pdf'):
            continue
        label = ' '.join(link.get_text(' ', strip=True).split())[:200]
        if label.casefold() in ('descarga', 'descargar', 'pdf'):
            row = link.find_parent('div', class_='row') or link.find_parent('tr')
            if row:
                label = ' '.join(row.get_text(' ', strip=True).split()).removesuffix(' Descarga')[:200]
        for rule in config['rules']:
            if parsed.hostname not in rule['hosts'] or not re.search(rule['path_pattern'], unquote(parsed.path), re.I):
                continue
            if rule.get('label_pattern') and not re.search(rule['label_pattern'], label, re.I):
                continue
            url = known.get(comparable_url(url), url)
            title = rule.get('title_prefix', '') + (label if len(label) >= 8 else rule['fallback_title'])
            entry = {'url': url, 'title': title[:240], 'agency': config.get('agency', ''),
                     'jurisdiction': config.get('jurisdiction', 'MX'), 'type': rule.get('type', 'guia_oficial'),
                     'pdf': True, 'index_articles': False, 'required_text': rule['required_text'],
                     'discovery_url': index['source_url']}
            found[url] = source_row(entry, origin_url=index['source_url'])
            break
    if not found:
        raise ValueError('Reviewed index yielded no matching PDF links; inspect its layout')
    if len(found) > 300:
        raise ValueError('Reviewed index exceeded discovery limit')
    return list(found.values())


def public_error(error):
    """Persist fixed error codes, never raw response bodies or credentials."""
    if isinstance(error, requests.HTTPError):
        status = error.response.status_code
        return ('retry' if status in (408, 429, 500, 502, 503, 504) else 'blocked', f'source_http_{status}')
    if isinstance(error, (requests.Timeout, requests.ConnectionError, TimeoutError)):
        return 'retry', 'source_or_extraction_timeout'
    if isinstance(error, requests.RequestException):
        return 'retry', 'source_transport_failure'
    known = [('allowlist', 'source_not_allowed'), ('Redirect host', 'redirect_not_allowed'),
             ('non-PDF', 'not_a_pdf'), ('size limit', 'original_too_large'), ('page limit', 'page_limit'),
             ('Expected title/content', 'document_identity_mismatch'), ('index yielded', 'index_layout_changed'),
             ('Extraction differs', 'extraction_conflict'), ('existing version', 'extraction_conflict'),
             ('No article headings', 'article_index_pending'), ('NUL', 'invalid_text'),
             ('Empty', 'empty_extraction'), ('Supabase', 'archive_transport_failure')]
    for term, code in known:
        if term.casefold() in str(error).casefold():
            return ('retry' if code == 'archive_transport_failure' else 'blocked'), code
    return ('blocked', 'source_validation_failed') if isinstance(error, ValueError) else ('retry', 'processing_failure')


def due_sources(sources, force=False, urls=None, timestamp=None):
    current = timestamp or datetime.now(timezone.utc)
    selected = []
    for source in sources:
        if not source['enabled'] or source.get('status') == 'blocked':
            continue
        if urls and source['source_url'] not in urls:
            continue
        scheduled = source.get('next_attempt_at')
        if not force and scheduled and datetime.fromisoformat(scheduled.replace('Z', '+00:00')) > current:
            continue
        selected.append(source)
    return sorted(selected, key=lambda item: (item['kind'] != 'index', item.get('last_checked_at') or '', item['source_url']))


class RefreshWorker:
    def __init__(self, client, fetcher, directory, run_id, owner, deadline):
        self.client, self.fetcher, self.directory = client, fetcher, Path(directory)
        self.run_id, self.owner, self.deadline = run_id, owner, deadline

    def heartbeat(self):
        if not self.client.rpc('aurora_legal_refresh_heartbeat', {'p_run_id': self.run_id, 'p_owner': self.owner}):
            raise RuntimeError('Refresh lease lost')

    def checkpoint(self, source, outcome, details, document=None, digest=None, error_code=None):
        accepted = self.client.rpc('aurora_legal_refresh_record', {
            'p_run_id': self.run_id, 'p_owner': self.owner, 'p_source_id': source['id'],
            'p_outcome': outcome, 'p_document_id': document['id'] if document else None,
            'p_hash': digest, 'p_details': details, 'p_error_code': error_code})
        if not accepted:
            raise RuntimeError('Refresh lease lost before checkpoint')

    def ensure_quality(self, document):
        complete_metadata(self.client, document)
        existing = self.client.rows('legal_document_quality', {'id': 'eq.' + document['id'], 'select': 'id,source_content_hash,analyzer_version'})
        if existing and existing[0]['source_content_hash'] == document['content_hash'] and existing[0]['analyzer_version'] >= ANALYZER_VERSION:
            return False
        save_quality(self.client, document, self.directory / 'pages')
        return True

    def ensure_articles(self, document, config):
        """Resume an interrupted append, without replacing any reviewed slice."""
        if document['review_status'] != 'no_revisado':
            return False
        expected = indexed_articles(config, document)
        current = self.client.rows('legal_articles', {'document_id': 'eq.' + document['id']})
        actual_slices = {(a['article_number'], a['occurrence'], a['text'], a['char_start'], a['char_end']) for a in current}
        expected_slices = {(a['article_number'], a['occurrence'], a['text'], a['char_start'], a['char_end']) for a in expected}
        if not actual_slices <= expected_slices:
            raise ValueError('Existing article index differs; no overwrite permitted')
        current_keys = {(a['article_number'], a['occurrence']) for a in current}
        missing = [a for a in expected if (a['article_number'], a['occurrence']) not in current_keys]
        self.client.upsert('legal_articles', missing)
        remote = self.client.rows('legal_articles', {'document_id': 'eq.' + document['id']})
        remote.sort(key=lambda item: item['char_start'])
        reconstruction(document, remote)
        if len(remote) != len(expected):
            raise ValueError('Article readback differs')
        return bool(missing)

    def archive_document(self, source):
        config = source['config']
        entry = automatic_entry(config, source['source_url'])
        resumed_original = False
        pending_hash, pending_path = source.get('last_original_hash'), source.get('last_original_storage_path')
        if source.get('error_code') == 'original_archived_ocr_pending' and pending_hash and pending_path:
            suffix = '.pdf' if config.get('pdf', True) else '.html'
            if pending_path != f'legal-raw/originals/{pending_hash[:2]}/{pending_hash}{suffix}':
                raise ValueError('Archived pending original path differs from its hash')
            data = self.client.object(pending_path)
            if sha(data) != pending_hash:
                raise ValueError('Archived pending original hash differs')
            metadata = {'hash': pending_hash, 'fetched_at': source['last_original_archived_at'],
                        'checked_at': now(), 'status_code': 200}
            resumed_original = True
        else:
            data, metadata = self.fetcher.fetch(source['source_url'], pdf=config.get('pdf', True))
        digest = sha(data)
        existing = self.client.rows('legal_documents', {'content_hash': 'eq.' + digest})
        same_source = next((item for item in existing if comparable_url(item['source_url']) == comparable_url(source['source_url'])), None)
        # Identical originals reached by aliases/mirrors are not duplicated.
        document = same_source or (existing[0] if existing else None)
        if document:
            if any(normalized(term) not in normalized(document['full_text']) for term in entry['required_text']):
                raise ValueError('Expected title/content not found in original')
            self.heartbeat()
            repaired = self.ensure_articles(document, config) if same_source else False
            quality_added = self.ensure_quality(document)
            details = {'bytes': len(data), 'http_status': metadata['status_code'], 'quality_analyzed': quality_added,
                       'human_review_preserved': True, 'article_index_resumed': repaired, 'readback': True}
            if document['source_url'] != source['source_url']:
                details['alias_of'] = document['source_url']
            self.checkpoint(source, 'unchanged', details, document, digest)
            return {'outcome': 'unchanged', 'document_id': document['id'], 'hash': digest, **details}
        remaining = max(1, min(1200, int(self.deadline - time.monotonic())))
        text, ocr = extract(data, self.directory / 'pages', max_pages=1500, max_seconds=remaining)
        legal_source, document, articles = records(entry, data, metadata, text, ocr)
        self.heartbeat()
        self.client.upload(document['storage_path'], data, document['media_type'])
        self.client.upsert('legal_sources', [legal_source])
        self.client.upsert('legal_documents', [document])
        saved = self.client.rows('legal_documents', {'id': 'eq.' + document['id']})[0]
        if saved['full_text'] != text:
            raise ValueError('Extraction differs from existing version; no overwrite permitted')
        if saved['review_status'] != 'no_revisado':
            # Another authorized reviewer may have acted between insertion and
            # readback; never rebuild or overwrite that reviewed article index.
            self.checkpoint(source, 'unchanged', {'human_review_preserved': True, 'readback': True}, saved, digest)
            return {'outcome': 'unchanged', 'document_id': saved['id'], 'hash': digest, 'human_review_preserved': True}
        self.client.upsert('legal_articles', articles)
        remote = self.client.rows('legal_articles', {'document_id': 'eq.' + document['id']})
        remote.sort(key=lambda item: item['char_start'])
        reconstruction(saved, remote)
        if len(remote) != len(articles):
            raise ValueError('Article readback differs')
        self.ensure_quality(saved)
        details = {'bytes': len(data), 'articles': len(articles), 'ocr': ocr,
                   'http_status': metadata['status_code'], 'quality_analyzed': True, 'readback': True,
                   'legal_change_verified': False, 'review_status': 'no_revisado',
                   'resumed_archived_original': resumed_original}
        self.checkpoint(source, 'imported', details, saved, digest)
        return {'outcome': 'imported', 'document_id': saved['id'], 'hash': digest, **details}

    def process(self, source, all_sources):
        self.heartbeat()
        try:
            if source['kind'] == 'index':
                data, metadata = self.fetcher.fetch(source['source_url'])
                candidates = discover(source, data, self.fetcher, all_sources)
                self.heartbeat()
                inserted = register_sources(self.client, candidates)
                details = {'matching_pdf_links': len(candidates), 'discovered': len(inserted), 'http_status': metadata['status_code']}
                self.checkpoint(source, 'index_checked', details, digest=metadata['hash'])
                return {'outcome': 'index_checked', **details}, inserted
            return self.archive_document(source), []
        except Exception as error:
            if 'lease lost' in str(error):
                raise
            outcome, code = public_error(error)
            details = {'error_code': code, 'raw_error_recorded': False}
            if outcome == 'retry' and source.get('consecutive_failures', 0) >= 7:
                outcome = 'blocked'
                details['last_error_code'] = code
                code = details['error_code'] = 'retry_limit_reached'
            self.checkpoint(source, outcome, details, error_code=code)
            return {'outcome': outcome, **details}, []


def run(args, client=None, fetcher=None):
    config = json.loads(args.config.read_text(encoding='utf-8'))
    if not args.apply:
        return {'applied': False, 'configured_documents': len(config['documents']), 'configured_indexes': len(config['indexes']),
                'network_requests': 0, 'mutations': 0}
    client = client or Client(args.connection_file)
    args.directory.mkdir(parents=True, exist_ok=True)
    fetcher = fetcher or RefreshFetcher(args.directory / 'raw')
    # Validate every seed before making any registry change.
    for entry in config['documents'] + config['indexes']:
        if not fetcher.allowed_url(entry['url']):
            raise ValueError('Configured source not on reviewed official allowlist')
    seed_registry(client, config)
    if args.seed_only:
        return {'applied': True, 'seed_only': True, 'sources': len(client.rows('legal_refresh_sources', {'select': 'id'}))}
    owner = str(uuid.uuid4())
    claim = client.rpc('aurora_legal_refresh_begin', {'p_run_key': args.run_key, 'p_owner': owner, 'p_trigger': args.trigger})
    if not claim.get('claimed'):
        return {'applied': True, 'skipped': claim.get('reason'), 'run_id': claim.get('run_id')}
    report = {'run_id': claim['run_id'], 'started_at': now(), 'applied': True, 'results': [], 'status': 'running'}
    write_json(args.directory / 'refresh-report.json', report)
    worker = RefreshWorker(client, fetcher, args.directory, claim['run_id'], owner, time.monotonic() + args.max_seconds)
    summary = {}
    try:
        sources = client.rows('legal_refresh_sources')
        queue = due_sources(sources, args.force, args.url)
        completed = client.rows('legal_refresh_events', {'run_id': 'eq.' + claim['run_id'], 'select': 'id,source_id'})
        seen = {item['source_id'] for item in completed}
        processed = 0
        while queue and processed < args.limit and time.monotonic() < worker.deadline:
            source = queue.pop(0)
            if source['id'] in seen:
                continue
            seen.add(source['id'])
            result, discovered = worker.process(source, sources)
            sources.extend(discovered)
            queue = discovered + queue
            processed += 1
            report['results'].append({'source_url': source['source_url'], **result})
            report['checked_at'] = now()
            write_json(args.directory / 'refresh-report.json', report)
            print(source['title'], result['outcome'], flush=True)
        events = client.rows('legal_refresh_events', {'run_id': 'eq.' + claim['run_id']})
        summary = {key: sum(event['outcome'] == key for event in events)
                   for key in ('imported', 'unchanged', 'index_checked', 'retry', 'blocked')}
        summary.update(processed=len(events), discovered=sum(event['details'].get('discovered', 0) for event in events),
                       quality_analyzed=sum(bool(event['details'].get('quality_analyzed')) for event in events),
                       remaining_in_batch=len(queue), budget_exhausted=bool(queue and time.monotonic() >= worker.deadline),
                       requested_limit=args.limit, document_review_status='no_revisado')
        status = 'partial' if summary['retry'] or summary['blocked'] or summary['remaining_in_batch'] else 'success'
        if not client.rpc('aurora_legal_refresh_finish', {'p_run_id': claim['run_id'], 'p_owner': owner,
                          'p_status': status, 'p_summary': summary}):
            raise RuntimeError('Refresh lease lost at finish')
        report.update(status=status, summary=summary, finished_at=now())
    except Exception:
        report.update(status='failed', error_code='worker_failure', summary=summary, finished_at=now())
        # Best effort: lease expiry allows a recovery run even if this call fails.
        try:
            client.rpc('aurora_legal_refresh_finish', {'p_run_id': claim['run_id'], 'p_owner': owner,
                       'p_status': 'failed', 'p_summary': summary, 'p_error_code': 'worker_failure'})
        except Exception:
            pass
        raise
    finally:
        write_json(args.directory / 'refresh-report.json', report)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', type=Path, default=CONFIG)
    parser.add_argument('--directory', type=Path, default=ROOT.parents[1] / '_local/legal-refresh')
    parser.add_argument('--connection-file')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--seed-only', action='store_true')
    parser.add_argument('--force', action='store_true', help='Ignore next-attempt time for a manually selected check; blocked/disabled sources remain untouched')
    parser.add_argument('--url', action='append', default=[])
    parser.add_argument('--limit', type=int, default=250)
    parser.add_argument('--max-seconds', type=int, default=2100)
    parser.add_argument('--trigger', choices=['schedule', 'manual', 'recovery'], default='manual')
    parser.add_argument('--run-key', default='manual-' + str(uuid.uuid4()))
    args = parser.parse_args()
    if not 1 <= args.limit <= 500 or not 30 <= args.max_seconds <= 2400:
        parser.error('Limits: 1..500 sources and 30..2400 seconds')
    if args.force and args.trigger == 'schedule':
        parser.error('Scheduled runs respect persisted retry times')
    try:
        report = run(args)
    except Exception as error:
        print(json.dumps({'status': 'failed', 'error_code': public_error(error)[1]}))
        return 1
    print(json.dumps({key: value for key, value in report.items() if key != 'results'}, ensure_ascii=False))
    return 1 if report.get('status') == 'failed' else 0


if __name__ == '__main__':
    raise SystemExit(main())
