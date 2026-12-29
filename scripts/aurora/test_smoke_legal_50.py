"""Local-only checks for the QA download safety boundary. No live API or credentials."""
import hashlib
import importlib.util
import io
import copy
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

SPEC=importlib.util.spec_from_file_location('aurora_legal_smoke_local',Path(__file__).with_name('smoke-legal-50.py'))
MODULE=importlib.util.module_from_spec(SPEC);sys.modules[SPEC.name]=MODULE;SPEC.loader.exec_module(MODULE)
CONTENT=b'%PDF-SYNTHETIC LOCAL TEST';HASH=hashlib.sha256(CONTENT).hexdigest()
URL=f'https://syntheticproject.supabase.co/storage/v1/object/sign/legal-raw/originals/{HASH[:2]}/{HASH}.pdf?token=synthetic-only&download=synthetic.pdf'
class Response(io.BytesIO):
 def __init__(self,body=CONTENT,status=200):
  super().__init__(body);self.status=status;self.headers={'Content-Type':'application/pdf'}
class Opener:
 def __init__(self,response):self.response=response;self.requests=[]
 def open(self,request,timeout):self.requests.append(request);return self.response
class DownloadBoundaryTests(unittest.TestCase):
 def test_accepts_only_exact_signed_original(self):
  self.assertEqual(MODULE.signed_original_url(URL,HASH),URL)
  for bad in [URL.replace('https:','http:'),URL.replace('supabase.co','supabase.co.evil.test'),URL.replace('supabase.co','supabase.com'),URL.replace('/originals/','/documents/'),URL.replace(HASH,'0'*64),URL.split('?')[0],URL.replace('https://','https://user:password@'),URL+'#fragment']:
   with self.subTest(case='synthetic invalid target'),self.assertRaises(MODULE.CheckFailure):MODULE.signed_original_url(bad,HASH)
 def test_signed_request_has_no_session_cookie_or_authorization(self):
  opener=Opener(Response())
  with patch.object(MODULE.urllib.request,'build_opener',return_value=opener) as factory:
   result=MODULE.fetch_signed(URL,HASH)
  self.assertEqual(result.body,CONTENT);self.assertEqual(result.status,200)
  self.assertEqual(len(factory.call_args.args),1);self.assertIsInstance(factory.call_args.args[0],MODULE.NoRedirect)
  headers={key.lower():value for key,value in opener.requests[0].header_items()}
  self.assertNotIn('cookie',headers);self.assertNotIn('authorization',headers);self.assertNotIn('origin',headers)
 def test_signed_redirect_or_changed_content_is_rejected(self):
  for response in [Response(status=302),Response(b'changed')]:
   with patch.object(MODULE.urllib.request,'build_opener',return_value=Opener(response)):
    with self.assertRaises(MODULE.CheckFailure):MODULE.fetch_signed(URL,HASH)
 def test_bounded_reader_and_no_redirect_handler(self):
  with self.assertRaises(MODULE.CheckFailure):MODULE.read_response(Opener(Response(b'x'*20)),MODULE.urllib.request.Request(URL),limit=10)
  self.assertIsNone(MODULE.NoRedirect().redirect_request(None,None,302,'Found',{},URL))
 def test_report_callback_never_copies_arbitrary_exception_messages(self):
  # Base smoke's check logs a generic type for exceptions that may contain remote response data.
  import tempfile
  with tempfile.TemporaryDirectory() as folder:
   instance=object.__new__(MODULE.LegalSmoke);instance.authenticated=set();instance.items={};instance.clients={};instance.report={'checks':[]};instance.report_path=Path(folder)/'report.json'
   def failure():raise ValueError('PRIVATE-RESPONSE-MUST-NOT-APPEAR')
   instance.check('synthetic_failure',failure)
   self.assertNotIn('PRIVATE-RESPONSE',instance.report_path.read_text())
   self.assertEqual(instance.report['checks'][0]['error_code'],'ValueError')

class FamilyFixture:
 def __init__(self):
  self.origin="https://aurora.example.test"
  self.clients={"viewer":object()}
  self.report={"ids":{}}
  self.downloads=[]
  self.reads={}
  self.mutate_metadata=False
  self.mutate_literal=False
  self.comparison_calls=0
  self.original_bytes=[b"%PDF-SYNTHETIC OLD",b"%PDF-SYNTHETIC NEW"]
  self.rows=[{"id":"10000000-0000-4000-8000-00000000000"+str(n+1),"title":"SYNTHETIC identity fixture","source_url":"https://official"+str(n+1)+".example.test/archived.pdf","family_key":MODULE.HIDALGO_FAMILY,"family_count":2,"content_hash":hashlib.sha256(self.original_bytes[n]).hexdigest(),"review_status":"no_revisado","media_type":"application/pdf"} for n in range(2)]
  self.federal={"id":"10000000-0000-4000-8000-000000000003","source_url":"https://federal.example.test/single.pdf","family_key":"source:https://federal.example.test/single.pdf","family_count":1}
  self.catalog=[self.federal,*self.rows]
  self.items={"document":self.federal}
  self.originals={row["content_hash"]:content for row,content in zip(self.rows,self.original_bytes)}
 def get(self,role,path):
  values={key:value[0] for key,value in MODULE.urllib.parse.parse_qs(MODULE.urllib.parse.urlsplit(path).query).items()}
  mode=values.get("mode")
  if mode=="documents":return {"items":copy.deepcopy(self.rows)}
  if mode=="versions":return {"document":copy.deepcopy(self.rows[0]),"items":copy.deepcopy(self.rows),"total":len(self.rows)}
  if mode=="document":
   identifier=values["id"];document=copy.deepcopy(next(row for row in self.rows if row["id"]==identifier))
   self.reads[identifier]=self.reads.get(identifier,0)+1
   if self.mutate_metadata and self.reads[identifier]>1:document["review_status"]="revisado_abogado"
   return {"document":document}
  if mode=="compare":
   self.comparison_calls+=1
   block=int(values.get("block",0))
   parts=[{"kind":"same","text":"SYNTHETIC literal text\n"},{"kind":"removed","text":"PRIVATE_OLD_LITERAL\n"},{"kind":"added","text":"PRIVATE_NEW_LITERAL\n"}] if block==0 else [{"kind":"same","text":"SYNTHETIC final block\n"}]
   if self.mutate_literal and self.comparison_calls>2:parts.append({"kind":"added","text":"unexpected change"})
   return {"left":copy.deepcopy(self.rows[0]),"right":copy.deepcopy(self.rows[1]),"parts":parts,"block":block,"blocks":2}
  raise AssertionError("unexpected synthetic request")
 def download(self,client,path,digest):
  self.downloads.append((path,digest))
  return MODULE.Result(200,self.originals[digest],{},1)

class AnonymousFixture:
 status=401
 def request(self,*args):return MODULE.Result(self.status,b"",{},1)

class FamilyComparisonTests(unittest.TestCase):
 def verify(self,fixture,anonymous=None):
  with patch.object(MODULE,"download_original",side_effect=fixture.download),patch.object(MODULE,"Client",return_value=anonymous or AnonymousFixture()):
   return MODULE.verify_existing_family(fixture)
 def test_prioritizes_real_family_key_over_first_catalog_document_and_verifies_before_after(self):
  fixture=FamilyFixture()
  result=self.verify(fixture)
  self.assertEqual(result["family_key"],MODULE.HIDALGO_FAMILY)
  self.assertTrue(result["different_source_urls"])
  self.assertEqual(result["blocks_checked"],2)
  self.assertEqual(result["changed_parts"],2)
  self.assertEqual(len(fixture.downloads),4)
  self.assertEqual(fixture.comparison_calls,4)
  self.assertTrue(result["originals_and_review_unchanged"])
  for original in result["originals"]:
   self.assertEqual(original["before_sha256"],original["after_sha256"])
   self.assertEqual(original["metadata_before_sha256"],original["metadata_after_sha256"])
   self.assertTrue(original["review_status_unchanged"])
  self.assertNotIn("PRIVATE_OLD_LITERAL",json.dumps(result))
  self.assertNotIn("PRIVATE_NEW_LITERAL",json.dumps(result))
  self.assertEqual(len(result["fragments"][0]["recorded_changed_fragments"]),2)
 def test_finds_hidalgo_independently_of_the_bounded_general_catalog_sample(self):
  fixture=FamilyFixture();fixture.catalog=[fixture.federal]
  self.assertEqual(self.verify(fixture)["family_key"],MODULE.HIDALGO_FAMILY)
 def test_different_instruments_are_rejected_even_if_titles_match(self):
  fixture=FamilyFixture();fixture.rows[1]["family_key"]="source:https://other.example.test/instrument.pdf"
  with self.assertRaisesRegex(MODULE.CheckFailure,"version_family_key_mismatch"):self.verify(fixture)
  self.assertEqual(fixture.downloads,[])
 def test_missing_second_version_is_a_real_dependency(self):
  fixture=FamilyFixture();fixture.rows=fixture.rows[:1];fixture.rows[0]["family_count"]=1;fixture.catalog=fixture.rows;fixture.items["document"]=fixture.rows[0]
  result=self.verify(fixture)
  self.assertEqual(result["result"],"blocked")
  self.assertEqual(result["dependencies"],["two_existing_versions_same_document_family"])
  self.assertEqual(fixture.downloads,[])
 def test_metadata_or_literal_changes_fail_the_after_snapshot(self):
  for field in ("mutate_metadata","mutate_literal"):
   fixture=FamilyFixture();setattr(fixture,field,True)
   with self.subTest(field=field),self.assertRaises(MODULE.CheckFailure):self.verify(fixture)
 def test_anonymous_comparison_is_never_accepted(self):
  fixture=FamilyFixture();anonymous=AnonymousFixture();anonymous.status=200
  with self.assertRaisesRegex(MODULE.CheckFailure,"anonymous_family_accessible"):self.verify(fixture,anonymous)

if __name__=='__main__':unittest.main()
