"""Local-only checks for the QA download safety boundary. No live API or credentials."""
import hashlib
import importlib.util
import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

SPEC=importlib.util.spec_from_file_location('aurora_legal_smoke_local',Path(__file__).resolve().parents[1]/'scripts/aurora/smoke-legal-50.py')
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
if __name__=='__main__':unittest.main()
