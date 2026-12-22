import json
import unittest
from pathlib import Path
from archive import manifest, split_articles, reconstruction, sha, ROOT, OfficialFetcher

def doc(text):
    return {'id':'00000000-0000-0000-0000-000000000001','full_text':text,'content_hash':'a'*64,
        'source_url':'https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf','fetched_at':'2026-12-22T00:00:00Z',
        'jurisdiction':'MX','effective_date':None,'last_amendment':None}
class ParsingTests(unittest.TestCase):
    def test_enye_suffix(self):
        self.assertEqual(split_articles(doc('Artículo 353-Ñ.- texto\n'))[0]['article_number'],'353-Ñ')
    def test_bis(self):
        self.assertEqual(split_articles(doc('Artículo 48 Bis.- texto\n'))[0]['article_number'],'48 Bis')
    def test_lowercase_reference_not_header(self):
        self.assertEqual(len(split_articles(doc('Artículo 1.- texto\nartículo 2.- referencia\n'))),1)
    def test_exact_slices_unicode(self):
        d=doc('encabezado ñ\nArtículo 1.- áé\nArtículo 2.- 👁\n')
        for r in split_articles(d):self.assertEqual(d['full_text'][r['char_start']:r['char_end']],r['text'])
    def test_transitorios_duplicate(self):
        rows=split_articles(doc('Artículo 1.- vigente\nTRANSITORIOS\nArtículo 1º.- entrada\n'))
        self.assertEqual([x['section'] for x in rows],['principal','historial_o_transitorio'])
        self.assertEqual([x['occurrence'] for x in rows],[1,2])
    def test_ordinal_transitorio(self):
        rows=split_articles(doc('Artículo 1.- ley\nTRANSITORIOS\nPrimero.- entrada\n'))
        self.assertEqual(rows[-1]['article_number'],'Primero')
    def test_reconstruction(self):
        d=doc('cabecera\nArtículo 1.- texto\nArtículo 2.- final\n')
        rows=reconstruction(d,split_articles(d))
        self.assertEqual(''.join(x['gap_before']+x['text']+x['tail_after'] for x in rows),d['full_text'])
    def test_tampered_slice_rejected(self):
        d=doc('Artículo 1.- texto\n');r=split_articles(d);r[0]['text']='changed'
        with self.assertRaises(ValueError):reconstruction(d,r)
    def test_identity_stable(self):
        d=doc('Artículo 1.- texto\n')
        self.assertEqual(split_articles(d),split_articles(d))
class ManifestTests(unittest.TestCase):
    def test_every_content_row_has_provenance(self):
        for t in ('legal_sources','legal_documents','nom_catalog','authorities','salary_tables','overtime_rules','template_catalog','termination_rules'):
            for r in manifest(t):
                self.assertRegex(r['source_url'],r'^https?://')
                self.assertRegex(r['content_hash'],r'^[0-9a-f]{64}$')
                self.assertEqual(r['review_status'],'no_revisado')
    def test_salary_values_and_evidence(self):
        rows=manifest('salary_tables')
        self.assertEqual({r['zone']:r['amount'] for r in rows},{'general':348.12,'frontera_norte':462.91})
        self.assertTrue(all(r['effective_from']=='2027-01-01' and r['evidence'] for r in rows))
    def test_overtime_years_limits(self):
        rows=manifest('overtime_rules')
        self.assertEqual({r['year']:r['double_hours'] for r in rows},{2027:9,2028:10,2029:11,2030:12})
        self.assertTrue(all((r['triple_hours'],r['max_per_day'],r['max_days_per_week'],r['max_combined'])==(4,4,4,12) for r in rows))
    def test_32_entities_center_and_tribunal(self):
        by={}
        for r in manifest('authorities'):by.setdefault(r['entity'],set()).add(r['type'])
        self.assertEqual(len(by),32)
        self.assertTrue(all({'centro_conciliacion','tribunal'}<=v for v in by.values()))
    def test_36_legacy_bodies(self):
        rows=[r for r in manifest('template_catalog') if r['evidence'].get('legacy_preserved')]
        self.assertEqual(len({r['template_key'] for r in rows}),36)
        for r in rows:self.assertEqual(sha(r['body'].encode()),r['evidence']['legacy_body_hash'])
    def test_all_templates_cited_and_unreviewed(self):
        rows=manifest('template_catalog')
        self.assertGreaterEqual(len({r['template_key'] for r in rows}),60)
        self.assertTrue(all(r['articles_cited'] and r['review_status']=='no_revisado' for r in rows))
    def test_eight_cases_no_automatic_classification(self):
        rows=manifest('termination_rules')
        self.assertEqual(len({r['case'] for r in rows}),8)
        self.assertTrue(all(r['components']['no_automatic_case_classification'] for r in rows))
    def test_termination_sources(self):
        for r in manifest('termination_rules'):
            self.assertTrue(r['evidence']['article_evidence'])
            hard=r['components']['hard_rule_20_days']
            self.assertFalse(hard['automatic'])
            self.assertEqual(set(hard['permitted_remission_articles']),{'49','52','439','947'})
    def test_article_439_is_four_months(self):
        r=next(x for x in manifest('termination_rules') if x['case']=='terminacion_colectiva')
        b=next(x for x in r['components']['branches'] if x['when']=='reajuste_por_maquinaria_o_procedimientos_439')
        c=next(x for x in b['components'] if x['component']=='indemnizacion_reajuste')
        self.assertEqual((c['months'],c['days_per_year'],c['twenty_day_gate']),(4,20,'439'))
    def test_known_nom_status_gap_is_preserved(self):
        self.assertTrue(any(r['status']=='vigencia_no_confirmada' for r in manifest('nom_catalog')))
if __name__=='__main__':unittest.main()
