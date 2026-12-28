import copy
import unittest
from metadata import declared_metadata, complete_metadata

TEXT = 'LEY SINTÉTICA\nNueva Ley publicada en el Diario Oficial de la Federación el 1º de abril de 2000\nÚltima Reforma DOF 15-01-2026\nArtículo 1.- Texto sintético.'
def document(**overrides):
    return {'id': 'synthetic', 'source_url': 'https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf',
            'content_hash': 'a' * 64, 'full_text': TEXT, 'fetched_at': '2026-12-27T00:00:00Z',
            'review_status': 'no_revisado', 'published_date': None, 'last_amendment': None, **overrides}

class MetadataTests(unittest.TestCase):
    def test_literal_headers_not_download_date(self):
        doc = document(); before = copy.deepcopy(doc); evidence = declared_metadata(doc)
        self.assertEqual(evidence['published_date']['value_date'], '2000-04-01')
        self.assertEqual(evidence['last_amendment']['value_date'], '2026-01-15')
        self.assertTrue(all(item['quote'] in doc['full_text'] for item in evidence.values()))
        self.assertEqual(doc, before)
    def test_reviewed_and_existing_values_preserved(self):
        self.assertEqual(declared_metadata(document(review_status='revisado_abogado')), {})
        evidence = declared_metadata(document(published_date='2001-01-01'))
        self.assertNotIn('published_date', evidence)
    def test_unselected_source_not_inferred(self):
        self.assertEqual(declared_metadata(document(source_url='https://www.imss.gob.mx/manual.pdf')), {})
    def test_operative_citation_and_later_page_not_header(self):
        text = 'Artículo 1.- Se cita la Última Reforma DOF 15-01-2026\n\f\nÚltima Reforma DOF 20-02-2026'
        self.assertEqual(declared_metadata(document(full_text=text)), {})
    def test_future_invalid_and_conflicting_dates_not_guessed(self):
        for text in ['Última Reforma DOF 01-01-2030', 'Última Reforma DOF 31-02-2026', 'Última Reforma DOF 01-01-2026\nÚltima Reforma DOF 02-01-2026']:
            self.assertEqual(declared_metadata(document(full_text=text)), {})
    def test_broken_lines_and_repeated_identical_dates(self):
        text = TEXT.replace('Diario Oficial', 'Diario\nOficial') + '\nÚltima Reforma DOF 15-01-2026'
        self.assertEqual(len(declared_metadata(document(full_text=text))), 2)
    def test_completion_updates_only_returned_fields(self):
        class Fake:
            def rpc(self, name, args):
                self.name, self.args = name, args
                return {'completed_fields': ['published_date'], 'values': {'published_date': '2000-04-01'}}
        fake = Fake(); doc = document(); before_text = doc['full_text']
        self.assertEqual(complete_metadata(fake, doc), ['published_date'])
        self.assertEqual(fake.args['p_hash'], 'a' * 64); self.assertEqual(doc['full_text'], before_text)
        self.assertEqual(doc['review_status'], 'no_revisado'); self.assertIsNone(doc['last_amendment'])

if __name__ == '__main__': unittest.main()
