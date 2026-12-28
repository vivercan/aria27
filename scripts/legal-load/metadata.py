"""Complete NULL legal dates only from explicit official edition headers.

Limited to the four reviewed Cámara URLs. A citation in operative text, a
download date or a filename is not evidence of the edition's legal dates.
"""
import argparse
from datetime import date
import json
from pathlib import Path
import re

from archive import Client, now, write_json

SOURCES = {f'https://www.diputados.gob.mx/LeyesBiblio/pdf/{law}.pdf' for law in ('LFT', 'LSS', 'CPEUM', 'LFTSE')}
MONTHS = {name: index for index, name in enumerate(('enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'), 1)}
MONTHS['setiembre'] = 9
PUBLICATION = re.compile(r'^[ \t]*(?:Nueva\s+Ley|Constituci[oó]n)\s+publicada\s+en\s+el\s+Diario\s+Oficial\s+de\s+la\s+Federaci[oó]n\s+el\s+(\d{1,2})[oº°]?\s+de\s+([a-z]+)\s+de\s+(\d{4})\b', re.I | re.M)
AMENDMENT = re.compile(r'^[ \t]*[uú]ltimas?\s+reformas?(?:\s+publicadas?\s+en)?\s+D\.?O\.?F\.?\s*:?\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b', re.I | re.M)


def declared_metadata(document):
    if document.get('source_url') not in SOURCES or document.get('review_status') != 'no_revisado':
        return {}
    header = document['full_text'].split('\n\f\n', 1)[0][:8000]
    header = re.split(r'^[ \t]*art[ií]culo\b', header, maxsplit=1, flags=re.I | re.M)[0]
    cutoff = date.fromisoformat(document['fetched_at'][:10])
    result = {}
    for field, pattern in [('published_date', PUBLICATION), ('last_amendment', AMENDMENT)]:
        if document.get(field):
            continue
        candidates = []
        for match in pattern.finditer(header):
            day, month, year = match.groups()
            try:
                month = MONTHS[month.casefold()] if field == 'published_date' else int(month)
                value = date(int(year), month, int(day))
            except (ValueError, KeyError):
                continue
            if date(1800, 1, 1) <= value <= cutoff:
                candidates.append({'value_date': value.isoformat(), 'quote': match.group(0).strip()})
        # Conflicting edition headers require review, not a guessed winner.
        if candidates and len({item['value_date'] for item in candidates}) == 1:
            result[field] = candidates[0]
    return result


def complete_metadata(client, document):
    evidence = declared_metadata(document)
    if not evidence:
        return []
    result = client.rpc('aurora_legal_complete_metadata', {'p_document_id': document['id'],
                        'p_hash': document['content_hash'], 'p_evidence': evidence})
    for field, value in result.get('values', {}).items():
        if field in ('published_date', 'last_amendment'):
            document[field] = value
    return result.get('completed_fields', [])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--connection-file')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--output', type=Path, default=Path('_local/legal-metadata/report.json'))
    args = parser.parse_args()
    client = Client(args.connection_file)
    results = []
    for url in sorted(SOURCES):
        for document in client.rows('legal_documents', {'source_url': 'eq.' + url}):
            evidence = declared_metadata(document)
            completed = complete_metadata(client, document) if args.apply and evidence else []
            results.append({'document_id': document['id'], 'source_url': url, 'content_hash': document['content_hash'],
                            'evidence': evidence, 'completed_fields': completed})
    report = {'checked_at': now(), 'applied': args.apply, 'documents': len(results),
              'completed_fields': sum(len(row['completed_fields']) for row in results), 'results': results}
    write_json(args.output, report)
    print(json.dumps({key: value for key, value in report.items() if key != 'results'}))


if __name__ == '__main__': main()
