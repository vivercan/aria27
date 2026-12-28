import copy
from pathlib import Path
import tempfile
import unittest
from archive import write_json
from quality import PAGE_BREAK, analyze_document, saved_ocr_flags


class QualityTests(unittest.TestCase):
    def document(self, text, **extra):
        return {'full_text': text, 'ocr': False, 'content_hash': 'a' * 64, **extra}

    def test_repeated_headers_clean_only_derived_text(self):
        pages = ['CÁMARA DE DIPUTADOS\nArtículo 1.- Conservación del derecho.\nDetalle ' + str(i) + '\n' for i in range(4)]
        document = self.document(PAGE_BREAK.join(pages)); before = copy.deepcopy(document)
        quality, rows = analyze_document(document)
        self.assertNotIn('CÁMARA DE DIPUTADOS', quality['search_text'])
        self.assertEqual(quality['search_text'].count('Artículo 1.-'), 4)
        self.assertEqual(PAGE_BREAK.join(row['text'] for row in rows), document['full_text'])
        self.assertEqual(document, before)

    def test_repeated_operative_clause_never_removed(self):
        clause = 'Se reconoce el derecho a vacaciones.'
        quality, _ = analyze_document(self.document(PAGE_BREAK.join([clause + '\nCuerpo\n' for _ in range(4)])))
        self.assertEqual(quality['search_text'].count(clause), 4)

    def test_sparse_and_corrupt_pages_are_flagged(self):
        quality, pages = analyze_document(self.document('x' + PAGE_BREAK + 'Texto \ufffd ilegible'))
        self.assertEqual(quality['flagged_pages'], [1, 2])
        self.assertIn('replacement_characters', [issue['code'] for issue in pages[1]['issues']])

    def test_ocr_unknown_is_not_invented_per_page(self):
        quality, pages = analyze_document(self.document('texto OCR', ocr=True))
        self.assertIsNone(pages[0]['ocr_applied'])
        self.assertIn('page_ocr_unknown', [issue['code'] for issue in quality['issues']])

    def test_explicit_ocr_provenance_and_cache_mismatch(self):
        document = self.document('texto OCR', ocr=True)
        _, pages = analyze_document(document, [True]); self.assertTrue(pages[0]['ocr_applied'])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / document['content_hash'] / '1.json'
            write_json(path, {'text': document['full_text'], 'extractor_version': 3, 'ocr': True})
            self.assertEqual(saved_ocr_flags(tmp, document['content_hash'], document['full_text']), [True])
            self.assertIsNone(saved_ocr_flags(tmp, document['content_hash'], 'different original'))

    def test_download_does_not_infer_legal_dates(self):
        document = self.document('Texto.', fetched_at='2026-12-27T00:00:00Z', title='manual2026.pdf')
        quality, _ = analyze_document(document)
        self.assertEqual(quality['missing_metadata'], ['published_date', 'effective_date', 'last_amendment'])
        self.assertNotIn('published_date', document)

    def test_invalid_provenance_length_fails(self):
        with self.assertRaisesRegex(ValueError, 'provenance'):
            analyze_document(self.document('a' + PAGE_BREAK + 'b'), [True])


if __name__ == '__main__': unittest.main()
