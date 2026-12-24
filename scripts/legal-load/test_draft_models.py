import re
import unittest
from archive import manifest
from draft_models import MODELS

class DraftModels(unittest.TestCase):
    def test_28_models_are_substantive_and_explicitly_unreviewed(self):
        rows=[r for r in manifest('template_catalog') if r['template_key'] in MODELS]
        self.assertEqual(len(rows),56)
        for r in rows:
            self.assertEqual(r['review_status'],'no_revisado')
            self.assertEqual(r['source_type'],'borrador')
            self.assertNotIn('ficha para redacción',r['name'].lower())
            self.assertNotIn('{{seccion_',r['body'])
            self.assertIn('NO REVISADO POR ABOGADO',r['body'])
            self.assertTrue(8<=len(set(re.findall(r'\{\{([^{}]+)\}\}',r['body'])))<=80)
            self.assertLessEqual(len(r['body']),40000)
            self.assertEqual(len(r['evidence']['sections']),len(MODELS[r['template_key']]))

    def test_every_section_has_exact_statutory_evidence(self):
        for r in manifest('template_catalog'):
            if r['template_key'] not in MODELS:continue
            evidence={e['article']:e for e in r['evidence']['article_evidence']}
            for section in r['evidence']['sections']:
                self.assertTrue(section['articles'])
                for number in section['articles']:
                    self.assertIn(number,r['articles_cited'])
                    self.assertIn(number,evidence)
                    e=evidence[number]
                    self.assertEqual(len(e['quote']),e['char_end']-e['char_start'])
                    self.assertEqual(e['source_url'],r['source_url'])
                    self.assertEqual(e['source_content_hash'],r['source_content_hash'])

    def test_legal_decisions_are_not_implied_by_template_completion(self):
        rows={r['template_key']:r for r in manifest('template_catalog') if r['format']=='docx'}
        self.assertIn('no se genera una baja automática',rows['contrato-capacitacion-inicial']['body'])
        self.assertIn('no presenta una solicitud',rows['solicitud-conciliacion']['body'])
        self.assertIn('no contiene renuncia de derechos',rows['acta-administrativa']['body'])
        self.assertIn('no se presumen veinte días',rows['convenio-terminacion']['body'].lower())
        self.assertIn('no la acredita',rows['contrato-plataformas']['body'])

if __name__=='__main__':unittest.main()
