"""Deterministic extraction diagnostics; no legal review or original rewriting."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

from archive import Client, ROOT, now, write_json

ANALYZER_VERSION = 1
PAGE_BREAK = '\n\f\n'
HEADER_WORDS = re.compile(r'c[aá]mara de diputados|congreso|secretar[ií]a|[uú]ltima reforma|diario oficial|www\.|https?://', re.I)
PAGE_NUMBER = re.compile(r'^(?:p[aá]gina\s*)?\d{1,4}(?:\s*(?:de|/)\s*\d{1,4})?$', re.I)
ARTICLE = re.compile(r'^art[ií]culo\b', re.I)


def page_issues(text, ocr_applied):
    issues = []
    letters = sum(c.isalnum() for c in text)
    if letters < 80:
        issues.append({'code': 'low_text', 'detail': f'{letters} caracteres alfanuméricos; comprobar portada, imagen o página vacía.'})
    replacements = text.count('\ufffd')
    if replacements:
        issues.append({'code': 'replacement_characters', 'detail': f'{replacements} caracteres de sustitución.'})
    words = re.findall(r'\w+', text)
    if len(words) > 60 and sum(len(word) == 1 for word in words) / len(words) > .30:
        issues.append({'code': 'fragmented_words', 'detail': 'Abundantes caracteres separados; revisar lectura y orden.'})
    if ocr_applied is True:
        issues.append({'code': 'ocr_requires_review', 'detail': 'Reconocimiento automático de esta página; contenido pendiente de revisión humana.'})
    return issues


def repeated_margins(pages):
    """Remove only repeated institutional/page-number margins in derived search.

    A repeated operative clause must remain, even when it falls on a page edge.
    The complete literal page and PDF are always retained separately.
    """
    counts = Counter()
    for page in pages:
        lines = [line.strip() for line in page.splitlines() if line.strip()]
        candidates = set(lines[:2] + lines[-2:])
        counts.update(line for line in candidates if len(line) <= 160 and not ARTICLE.match(line)
                      and (HEADER_WORDS.search(line) or PAGE_NUMBER.fullmatch(line)))
    threshold = max(3, (len(pages) * 3 + 4) // 5)
    return {line for line, count in counts.items() if count >= threshold}


def analyze_document(document, ocr_flags=None):
    text = document['full_text']
    if not isinstance(text, str) or not text.strip():
        raise ValueError('Empty original extraction')
    literal_pages = text.split(PAGE_BREAK)
    if not 1 <= len(literal_pages) <= 1500:
        raise ValueError('Page count outside diagnostic limit')
    if ocr_flags is not None and len(ocr_flags) != len(literal_pages):
        raise ValueError('OCR page provenance differs from original')
    headers = repeated_margins(literal_pages)
    pages = []
    removed = 0
    for number, literal in enumerate(literal_pages, 1):
        lines = literal.splitlines(keepends=True)
        nonempty = [i for i, line in enumerate(lines) if line.strip()]
        edge = set(nonempty[:2] + nonempty[-2:])
        cleaned = []
        for i, line in enumerate(lines):
            if i in edge and line.strip() in headers:
                removed += 1
            else:
                cleaned.append(line)
        # For historical OCR records without per-page provenance, NULL means
        # unknown; it never incorrectly labels every page as OCR or digital.
        applied = ocr_flags[number - 1] if ocr_flags is not None else (None if document.get('ocr') else False)
        pages.append({'page_number': number, 'text': literal, 'search_text': ''.join(cleaned),
                      'ocr_applied': applied, 'characters': len(literal), 'issues': page_issues(literal, applied)})
    if PAGE_BREAK.join(page['text'] for page in pages) != text:
        raise ValueError('Diagnostic pages changed the original')
    missing = [field for field in ('published_date', 'effective_date', 'last_amendment') if not document.get(field)]
    issues = []
    if document.get('ocr'):
        issues.append({'code': 'document_has_ocr', 'detail': 'Extracción OCR pendiente de revisión humana; este diagnóstico no acredita exactitud.'})
        if ocr_flags is None:
            issues.append({'code': 'page_ocr_unknown', 'detail': 'No existe trazabilidad OCR por página en esta extracción histórica.'})
    if removed:
        issues.append({'code': 'repeated_margins_removed', 'detail': f'{removed} encabezados o pies repetidos excluidos únicamente del índice derivado.'})
    if missing:
        issues.append({'code': 'missing_legal_dates', 'detail': 'Fechas no determinadas: ' + ', '.join(missing) + '. No se infieren de la descarga ni del nombre del archivo.'})
    quality = {'pages_count': len(pages), 'flagged_pages': [p['page_number'] for p in pages if p['issues']],
               'search_text': PAGE_BREAK.join(p['search_text'] for p in pages), 'missing_metadata': missing,
               'issues': issues, 'analyzer_version': ANALYZER_VERSION}
    return quality, pages


def saved_ocr_flags(cache, digest, text):
    """Use a local extraction cache only if every literal page matches."""
    flags = []
    for number, literal in enumerate(text.split(PAGE_BREAK), 1):
        path = Path(cache) / digest / f'{number}.json'
        if not path.exists():
            return None
        item = json.loads(path.read_text(encoding='utf-8'))
        if item.get('text') != literal or item.get('extractor_version') != 3:
            return None
        flags.append(bool(item['ocr']))
    return flags


def save_quality(client, document, cache=None):
    from metadata import complete_metadata
    complete_metadata(client, document)
    flags = saved_ocr_flags(cache, document['content_hash'], document['full_text']) if cache else None
    quality, pages = analyze_document(document, flags)
    count = client.rpc('aurora_legal_write_quality', {'p_document_id': document['id'], 'p_hash': document['content_hash'],
                       'p_quality': quality, 'p_pages': pages})
    if count != len(pages):
        raise ValueError('Quality readback count differs')
    return {'document_id': document['id'], 'title': document['title'], 'pages': len(pages),
            'flagged_pages': quality['flagged_pages'], 'missing_metadata': quality['missing_metadata'],
            'issues': quality['issues'], 'source_content_hash': document['content_hash']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--connection-file')
    parser.add_argument('--output', type=Path, default=ROOT.parents[1] / '_local/legal-quality/report.json')
    parser.add_argument('--cache', type=Path)
    parser.add_argument('--only-ocr', action='store_true')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--limit', type=int, default=250)
    args = parser.parse_args()
    if not 1 <= args.limit <= 1000:
        parser.error('--limit must be 1..1000')
    client = Client(args.connection_file)
    documents = client.rows('legal_documents', {'ocr': 'eq.true'} if args.only_ocr else {})[:args.limit]
    report = {'started_at': now(), 'applied': args.apply, 'scope': 'Technical extraction diagnostics, not legal review', 'success': [], 'failures': []}
    for document in documents:
        try:
            if args.apply:
                result = save_quality(client, document, args.cache)
            else:
                quality, pages = analyze_document(document)
                result = {'document_id': document['id'], 'title': document['title'], 'pages': len(pages),
                          'flagged_pages': quality['flagged_pages'], 'missing_metadata': quality['missing_metadata'], 'issues': quality['issues']}
            report['success'].append(result)
        except Exception as error:
            report['failures'].append({'document_id': document['id'], 'error_type': type(error).__name__})
        report['checked_at'] = now()
        write_json(args.output, report)
    print(json.dumps({'documents': len(report['success']), 'failures': len(report['failures']), 'applied': args.apply}))
    return 1 if report['failures'] else 0


if __name__ == '__main__':
    raise SystemExit(main())
