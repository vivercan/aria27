import json
import unittest
import tempfile
from unittest.mock import Mock, patch
from pathlib import Path
from archive import manifest, split_articles, reconstruction, sha, ROOT, OfficialFetcher
from intake import records, indexed_articles, evidence_only, main as intake_main
from nom_fields import scope_span
from nom_status import enrich as enrich_status, status_evidence
from reindex import prepare, signature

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
    def test_named_decree_transitory_heading_and_compound_number(self):
        d=doc('ARTÍCULO 10\nDerechos.\nTRANSITORIOS DEL DECRETO POR EL QUE SE EXPIDE LA CONSTITUCIÓN\nPRIMERO. - Vigencia.\nVIGÉSIMO QUINTO. - Régimen laboral.\n')
        rows=split_articles(d)
        self.assertEqual([r['article_number'] for r in rows],['10','Primero','Vigésimo Quinto'])
        self.assertEqual([r['section'] for r in rows],['principal','historial_o_transitorio','historial_o_transitorio'])
        rebuilt=reconstruction(d,rows)
        self.assertEqual(''.join(r['gap_before']+r['text']+r['tail_after'] for r in rebuilt),d['full_text'])
    def test_prefixed_transitory_heading(self):
        rows=split_articles(doc('Artículo 1.- contenido\nArtículos Transitorios\nÚNICO.- disposición.\n'))
        self.assertEqual(rows[-1]['article_number'],'Único')
        self.assertEqual(rows[-1]['section'],'historial_o_transitorio')
    def test_uppercase_prefixed_ordinal_transitorios(self):
        d=doc('ARTÍCULO 1.- texto\nTRANSITORIOS\nARTÍCULO PRIMERO.- Vigencia.\nARTICULO VIGÉSIMO QUINTO.- Régimen.\nArtículo Segundo.- Continuación.\nArticulo Tercero.- Final.\n')
        rows=split_articles(d)
        self.assertEqual([r['article_number'] for r in rows],['1','Primero','Vigésimo Quinto','Segundo','Tercero'])
        self.assertTrue(all(r['section']=='historial_o_transitorio' for r in rows[1:]))
        rebuilt=reconstruction(d,rows)
        self.assertEqual(''.join(r['gap_before']+r['text']+r['tail_after'] for r in rebuilt),d['full_text'])
    def test_lowercase_prefixed_ordinal_reference_not_header(self):
        rows=split_articles(doc('Artículo 1.- texto\nTRANSITORIOS\nPRIMERO.- entrada\nartículo segundo.- referencia en párrafo\n'))
        self.assertEqual([r['article_number'] for r in rows],['1','Primero'])
    def test_uppercase_ordinal_before_transitorios_not_operative_article(self):
        rows=split_articles(doc('ARTÍCULO PRIMERO.- encabezado de decreto\nArtículo 1.- contenido\n'))
        self.assertEqual([r['article_number'] for r in rows],['1'])
    def test_explicit_word_numbered_state_source_preserves_printed_numbers(self):
        d=doc('Cabecera\nARTÍCULO PRIMERO.- ámbito\nARTÍCULO TRIGÉSIMO quater.- permiso\nARTÍCULO CIENTO SESENTA Y TRES.- multa\nTRANSITORIOS\nPRIMERO.- vigencia\n')
        d['source_url']=manifest('word-numbered-sources')[0]
        rows=split_articles(d)
        self.assertEqual([r['article_number'] for r in rows],['Primero','Trigésimo Quater','Ciento Sesenta Y Tres','Primero'])
        self.assertEqual([r['section'] for r in rows],['principal']*3+['historial_o_transitorio'])
        self.assertEqual(rows[-1]['occurrence'],2)
        rebuilt=reconstruction(d,rows)
        self.assertEqual(''.join(r['gap_before']+r['text']+r['tail_after'] for r in rebuilt),d['full_text'])
    def test_word_numbered_state_latin_suffix_and_roman_reference(self):
        d=doc('ARTÍCULO VIGÉSIMO SEXTO - BIS.- contenido\nARTÍCULO VI;\nARTÍCULO TRIGÉSIMO ter.- otro\n')
        d['source_url']=manifest('word-numbered-sources')[0]
        rows=split_articles(d)
        self.assertEqual([r['article_number'] for r in rows],['Vigésimo Sexto - Bis','Trigésimo Ter'])
    def test_compound_ordinal_before_transitory_heading_is_not_article(self):
        rows=split_articles(doc('VIGÉSIMO QUINTO.- referencia introductoria\nArtículo 1.- contenido\n'))
        self.assertEqual([r['article_number'] for r in rows],['1'])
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
    def test_table_of_contents_is_not_an_article(self):
        rows=split_articles(doc('ARTÍCULO 1 ................................ 8\nARTÍCULO 2 ........ 9\nARTÍCULO 1\nTexto real\nARTÍCULO 2\nTexto final\n'))
        self.assertEqual([(r['article_number'],r['occurrence']) for r in rows],[('1',1),('2',1)])
    def test_compound_state_article_suffix(self):
        rows=split_articles(doc('Artículo 46-bis-4.- texto\nARTICULO 35-Septies.- otro\n'))
        self.assertEqual([r['article_number'] for r in rows],['46-Bis-4','35-Septies'])
    def test_puebla_footnote_header(self):
        rows=split_articles(doc('ARTÍCULO 1 1\nTexto real\nARTÍCULO 2\nOtro\n'))
        self.assertEqual([r['article_number'] for r in rows],['1','2'])

class IntakeTests(unittest.TestCase):
    def setUp(self):
        self.entry={'url':'https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf',
                    'title':'Ley de prueba','jurisdiction':'MX','required_text':['Ley de prueba']}
        self.data=b'%PDF-original';self.meta={'hash':sha(self.data),'fetched_at':'2026-12-22T00:00:00Z','status_code':200}
        self.text='Ley de prueba\nArtículo 1.- contenido\n'
    def test_wrong_document_rejected(self):
        with self.assertRaises(ValueError):records(self.entry,self.data,self.meta,'Documento ajeno',False)
    def test_unknown_dates_stay_null(self):
        s,d,a=records(self.entry,self.data,self.meta,self.text,False)
        self.assertIsNone(d['effective_date']);self.assertIsNone(d['last_amendment'])
        self.assertTrue(all(r['review_status']=='no_revisado' for r in [s,d,*a]))
    def test_date_without_quote_rejected(self):
        with self.assertRaises(ValueError):records({**self.entry,'last_amendment':'2026-01-01'},self.data,self.meta,self.text,False)
    def test_quote_not_in_original_rejected(self):
        with self.assertRaises(ValueError):records({**self.entry,'last_amendment':'2026-01-01','date_evidence':{'last_amendment':'Primero de enero de 2026'}},self.data,self.meta,self.text,False)
    def test_ids_and_storage_are_deterministic(self):
        first=records(self.entry,self.data,self.meta,self.text,False)
        self.assertEqual(first,records(self.entry,self.data,self.meta,self.text,False))
        self.assertIn(sha(self.data),first[1]['storage_path'])
    def test_mismatched_digest_rejected(self):
        with self.assertRaises(ValueError):records(self.entry,self.data,{**self.meta,'hash':'b'*64},self.text,False)
    def test_manual_replay_does_not_index_cited_articles(self):
        entry={**self.entry,'index_articles':False}
        source,document,articles=records(entry,self.data,self.meta,self.text,True)
        self.assertEqual(articles,[])
        self.assertEqual(indexed_articles(entry,document),[])
        self.assertTrue(document['ocr'])
    def test_evidence_only_requires_no_index_and_reason(self):
        entry={**self.entry,'catalog_action':'evidence_only'}
        with self.assertRaises(ValueError):evidence_only(entry)
        self.assertTrue(evidence_only({**entry,'index_articles':False,'notes':'Iniciativa, no ley promulgada.'}))
    def test_unknown_catalog_action_rejected(self):
        with self.assertRaises(ValueError):evidence_only({'catalog_action':'silently_publish'})
    def test_default_intake_is_catalogued(self):
        self.assertFalse(evidence_only(self.entry))
    def test_excluded_original_never_writes_catalog_and_resume_avoids_duplicate_event(self):
        entry={**self.entry,'catalog_action':'evidence_only','index_articles':False,
               'notes':'Iniciativa, no ley promulgada.'}
        client=Mock();client.rows.return_value=[]
        fetcher=Mock();fetcher.fetch.return_value=(self.data,self.meta)
        with tempfile.TemporaryDirectory() as tmp:
            src=Path(tmp)/'sources.json';src.write_text(json.dumps([entry]))
            argv=['intake.py','--sources',str(src),'--directory',str(Path(tmp)/'out'),'--apply','--resume']
            with patch('sys.argv',argv),patch('intake.Client',return_value=client),patch('intake.OfficialFetcher',return_value=fetcher),patch('intake.extract',return_value=(self.text,False)),patch('builtins.print'):
                self.assertEqual(intake_main(),0)
                report=json.loads((Path(tmp)/'out/intake-report.json').read_text())
                self.assertEqual(report['success'],[])
                self.assertFalse(report['evidence_only'][0]['catalogued'])
                self.assertEqual(json.loads((Path(tmp)/'out/legal_documents.json').read_text()),[])
                client.upsert.assert_not_called()
                self.assertEqual(sum(c.args[2]=='excluded_source' for c in client.log.call_args_list),1)
                client.log.reset_mock();client.rows.return_value=[{'event':'excluded_source'}]
                self.assertEqual(intake_main(),0)
                self.assertEqual(sum(c.args[2]=='excluded_source' for c in client.log.call_args_list),0)
                client.upsert.assert_not_called()

class NomFieldTests(unittest.TestCase):
    def test_contents_index_excluded(self):
        text='2. Campo de aplicación\n3. Referencias\n1. Objetivo\nUn objetivo.\n2. Campo de aplicación\nEsta Norma aplica a todos los centros de trabajo indicados.\n3. Referencias\nOtras normas.'
        start,end,body=scope_span(text)
        self.assertEqual(body,'Esta Norma aplica a todos los centros de trabajo indicados.')
        self.assertEqual(text[start:end],body)
    def test_subclauses_and_exceptions_preserved(self):
        text='2. Campo de aplicación\n2.1 Esta Norma aplica a los centros indicados.\n2.2 Esta Norma no aplica a los casos exceptuados.\n3. Referencias\nTexto.'
        self.assertIn('2.2 Esta Norma no aplica',scope_span(text)[2])
    def test_ambiguous_bodies_rejected(self):
        text='2. Campo de aplicación\nEsta Norma aplica al sector primero indicado.\n3. Referencias\n2. Campo de aplicación\nEsta Norma aplica al sector segundo indicado.\n3. Referencias'
        with self.assertRaises(ValueError):scope_span(text)
    def test_bundled_dof_standards_do_not_mix(self):
        text='NORMA Oficial Mexicana: NOM-013-STPS-1993.\n1.1 Campo de aplicación.\nEsta Norma aplica a la exposición de radiaciones no ionizantes.\n2. Referencias\nNORMA Oficial Mexicana: NOM-018-STPS-1993.\n1.1 Campo de aplicación.\nEsta Norma aplica a los vestidores y regaderas indicados.\n2. Referencias'
        self.assertNotIn('vestidores',scope_span(text,'NOM-013-STPS-1993')[2])
    def test_replaced_norm_in_preamble_does_not_truncate(self):
        text='NORMA Oficial Mexicana NOM-030-STPS-2009\nConsiderando la modificación de la\nNorma Oficial Mexicana NOM-030-STPS-2006\n2. Campo de aplicación\nLa presente Norma rige en todo el territorio nacional y aplica en todos los centros de trabajo.\n3. Definiciones'
        self.assertIn('territorio nacional',scope_span(text,'NOM-030-STPS-2009')[2])
class ReindexTests(unittest.TestCase):
    def sample(self):
        d=doc('cabecera\nArtículo 1.- literal ñ\nArtículo 2.- final\n')
        d.update(source_url='https://www.diputados.gob.mx/example.pdf',review_status='no_revisado')
        return d,split_articles(d)
    def test_reviewed_document_rejected(self):
        d,rows=self.sample();d['review_status']='revisado_abogado'
        with self.assertRaises(ValueError):prepare(d,rows)
    def test_reviewed_article_rejected(self):
        d,rows=self.sample();rows[0]['review_status']='revisado_abogado'
        with self.assertRaises(ValueError):prepare(d,rows)
    def test_manual_without_index_rejected(self):
        d,_=self.sample()
        with self.assertRaises(ValueError):prepare(d,[])
    def test_exact_preparation_is_idempotent(self):
        d,rows=self.sample();new,payload=prepare(d,rows)
        self.assertEqual(signature(rows),signature(new))
        self.assertEqual(''.join(r['gap_before']+r['text']+r['tail_after'] for r in payload),d['full_text'])

class NomStatusTests(unittest.TestCase):
    def sample(self):
        row={'id':'old','code':'NOM-100-STPS-1994','dof_date':'1996-01-08','status':'vigencia_no_confirmada',
             'review_status':'no_revisado','source_url':'https://www.stps.gob.mx/original.pdf',
             'source_content_hash':'a'*64,'evidence':{'scope_span':{'literal':True}},'notes':'Literal'}
        d=doc('Clave de la Norma: NOM-100-STPS-1994 Título de la Norma: X Estado de la Norma: Vigente Fecha de publicación en el DOF: 8/1/1996 Información general')
        d.update(source_url='https://platiica.economia.gob.mx/normalizacion/nom-100-stps-1994/',review_status='no_revisado')
        return row,d
    def test_explicit_status_and_original_preserved(self):
        row,d=self.sample();new=enrich_status(row,d)
        self.assertEqual(new['status'],'vigente')
        self.assertEqual(new['source_content_hash'],row['source_content_hash'])
        self.assertEqual(new['evidence']['scope_span'],row['evidence']['scope_span'])
        self.assertEqual(new['review_status'],'no_revisado')
    def test_replay_does_not_create_version(self):
        row,d=self.sample();new=enrich_status(row,d)
        self.assertIsNone(enrich_status(new,d))
    def test_wrong_code_rejected(self):
        row,d=self.sample();d['full_text']=d['full_text'].replace('NOM-100','NOM-101')
        with self.assertRaises(ValueError):status_evidence(row,d)
    def test_date_conflict_rejected(self):
        row,d=self.sample();row['dof_date']='1996-01-09'
        with self.assertRaises(ValueError):status_evidence(row,d)
    def test_human_review_never_changed(self):
        row,d=self.sample();row['review_status']='revisado_abogado'
        with self.assertRaises(ValueError):enrich_status(row,d)
    def test_future_cancellation_is_not_current_status(self):
        row,d=self.sample();d['full_text']=d['full_text'].replace('Estado de la Norma: Vigente','Se cancelará esta norma')
        with self.assertRaises(ValueError):status_evidence(row,d)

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
