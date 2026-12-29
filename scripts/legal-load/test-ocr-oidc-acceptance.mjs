import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { OCR_WORKER_AUDIENCE, OCR_WORKFLOW_REF, verifyOcrIdentity } from '../../src/lib/aurora/legal-ocr-identity.ts';
import { permittedClaims, probeAnonymous, sanitizeWorkerReport, workerReport } from './ocr-oidc-acceptance.mjs';

const keys = await generateKeyPair('RS256');
const resolver = createLocalJWKSet({ keys:[{ ...await exportJWK(keys.publicKey),kid:'synthetic',alg:'RS256',use:'sig' }] });
const valid = () => {
  const now=Math.floor(Date.now()/1000);
  return { iss:'https://token.actions.githubusercontent.com',aud:OCR_WORKER_AUDIENCE,
    sub:'repo:vivercan/aria27:ref:refs/heads/main',iat:now,nbf:now,exp:now+300,jti:'never-print-jti',
    repository:'vivercan/aria27',repository_id:'1112107232',repository_owner:'vivercan',repository_owner_id:'223209888',
    ref:'refs/heads/main',ref_type:'branch',workflow_ref:OCR_WORKFLOW_REF,runner_environment:'github-hosted',
    event_name:'workflow_dispatch',run_id:'1234',run_attempt:'1',
    access_token:'NEVER_PRINT_SECRET',download_url:'https://example.invalid/signed?token=NEVER_PRINT_SECRET' };
};
const signed = overrides => new SignJWT({ ...valid(),...overrides }).setProtectedHeader({ alg:'RS256',kid:'synthetic' }).sign(keys.privateKey);
const verify = token => verifyOcrIdentity(token,resolver);
test('claims report follows actual endpoint verifier and contains only permitted fields', async () => {
  const token=await signed();
  const report=await permittedClaims(token,verify);
  assert.equal(report.status,'verified');
  assert.deepEqual(Object.keys(report.claims).sort(),['iss','aud','sub','repository','repository_id','repository_owner','repository_owner_id','ref','ref_type','workflow_ref','event_name','run_id','run_attempt'].sort());
  assert.equal(report.claims.repository_id,'1112107232');
  assert.equal(report.lifetime_seconds,300);
  assert.ok(report.age_seconds >= -5 && report.age_seconds < 10);
  assert.equal(report.server_authentication_proven,false);
  assert.equal(report.ocr_original_verified,false);
  for (const secret of [token,'never-print-jti','NEVER_PRINT_SECRET','download_url','access_token']) assert.ok(!JSON.stringify(report).includes(secret));
});
test('claims from a wrong branch never become a verified report', async () => {
  await assert.rejects(permittedClaims(await signed({ ref:'refs/heads/other' }),verify));
});
test('anonymous probe uses no authorization, cookie, redirects or side-effect command', async () => {
  let calls=0;
  const result=await probeAnonymous(async (url,options) => {
    calls++;
    assert.equal(url,OCR_WORKER_AUDIENCE);
    assert.equal(options.method,'POST');
    assert.equal(options.body,'{}');
    assert.equal(options.redirect,'manual');
    assert.equal(options.credentials,'omit');
    assert.deepEqual(options.headers,{ 'Content-Type':'application/json' });
    return new Response(JSON.stringify({ error:'unauthorized',access_token:'NEVER_PRINT_SECRET' }),{ status:401 });
  });
  assert.equal(calls,1);
  assert.equal(result.passed,true);
  assert.equal(result.http_status,401);
  assert.ok(!JSON.stringify(result).includes('NEVER_PRINT_SECRET'));
});
test('disabled endpoint remains a blocked acceptance instead of authenticated success', async () => {
  const result=await probeAnonymous(async () => new Response('{"error":"worker_disabled"}',{ status:503 }));
  assert.equal(result.status,'worker_disabled');
  assert.equal(result.passed,false);
  assert.equal(result.anonymous_denied,false);
});
test('redirect or unrelated 401 does not prove Aurora authentication', async () => {
  for (const response of [new Response('',{ status:302 }),new Response('{"error":"other"}',{ status:401 })]) {
    const result=await probeAnonymous(async () => response);
    assert.equal(result.passed,false);
    assert.equal(result.status,'unexpected_response');
  }
});
test('worker report drops secrets and arbitrary nested strings before logging', () => {
  const report=sanitizeWorkerReport({ status:'finished',run_id:'00000000-0000-4000-8000-000000000001',
    jti:'never-print-jti',jwt:'NEVER_PRINT_SECRET',download_url:'https://example.invalid/signed?token=NEVER_PRINT_SECRET',
    operational_acceptance:true,summary:{ processed:1,imported:1,runtime:'github-oidc-ocr',worker_failed:false,access_token:'NEVER_PRINT_SECRET' },
    results:[{ source_id:'00000000-0000-4000-8000-000000000002',content_hash:'a'.repeat(64),outcome:'imported',
      review_status:'no_revisado',download_url:'https://example.invalid/NEVER_PRINT_SECRET',full_text:'NEVER_PRINT_SECRET',jti:'never-print-jti' }] });
  assert.equal(report.summary.processed,1);
  assert.equal(report.results[0].outcome,'imported');
  assert.equal(report.operational_acceptance,false);
  assert.equal(report.ocr_original_verified,false);
  assert.ok(!JSON.stringify(report).includes('NEVER_PRINT_SECRET'));
  assert.ok(!JSON.stringify(report).includes('never-print-jti'));
});
test('an empty authenticated queue remains pending OCR of a real original', () => {
  const report=sanitizeWorkerReport({ status:'finished',summary:{ processed:0,imported:0,unchanged:0,retry:0,blocked:0 },results:[] });
  assert.equal(report.queue_observation,'empty');
  assert.equal(report.operational_acceptance,false);
  assert.equal(report.ocr_original_verified,false);
});
test('missing worker report is explicitly not run', async () => {
  const report=await workerReport(async () => { const error=new Error('synthetic');error.code='ENOENT';throw error; });
  assert.equal(report.status,'not_run');
  assert.equal(report.worker_report_present,false);
});
test('oversized or malformed worker reports fail before any content is emitted', async () => {
  await assert.rejects(workerReport(async () => 'x'.repeat(64001)));
  await assert.rejects(workerReport(async () => '{"secret":"NEVER_PRINT_SECRET"'));
});
test('daily queue has one schedule, bounded fallback, main identity and sanitized artifacts', async () => {
  const workflow=await readFile(new URL('../../.github/workflows/aurora-legal-ocr-oidc.yml',import.meta.url),'utf8');
  assert.match(workflow,/workflow_dispatch:/);
  assert.match(workflow,/if: github\.ref == 'refs\/heads\/main'\s*\n/);
  assert.ok(!workflow.includes('vars.AURORA_LEGAL_OCR_OIDC_ENABLED'));
  assert.ok(!/^\s+(push|pull_request):/m.test(workflow));
  assert.match(workflow,/schedule:\s*\n\s*- cron: '17 12 \* \* \*'/);
  assert.match(workflow,/OCR_LIMIT: \$\{\{ inputs\.limit \|\| '3' \}\}/);
  assert.match(workflow,/default: '1'/);
  const legacy=await readFile(new URL('../../.github/workflows/aurora-legal-refresh.yml',import.meta.url),'utf8');
  assert.ok(!/^\s+schedule:/m.test(legacy));
  assert.match(legacy,/workflow_dispatch:/);
  assert.match(workflow,/path: _local\/legal-ocr-oidc\/acceptance-\*\.json/);
  assert.ok(!workflow.includes('cat _local/legal-ocr-oidc/report.json'));
  assert.ok(!workflow.includes('secrets.SUPABASE'));
});

test('schedule observation preserves pending original acceptance', () => {
  const report=sanitizeWorkerReport({ status:'finished',claim_attempts:2,
    summary:{ trigger:'schedule',advanced_ocr_scheduled:true,processed:0,imported:0,worker_failed:false } });
  assert.equal(report.summary.trigger,'schedule');
  assert.equal(report.summary.advanced_ocr_scheduled,true);
  assert.equal(report.claim_attempts,2);
  assert.equal(report.queue_observation,'empty');
  assert.equal(report.operational_acceptance,false);
  assert.equal(report.ocr_original_verified,false);
  for (const trigger of ['manual',undefined,'other']) {
    const manual=sanitizeWorkerReport({ status:'finished',summary:{ trigger,advanced_ocr_scheduled:true,processed:0 } });
    assert.equal(manual.summary.advanced_ocr_scheduled,false);
  }
});
test('busy exhaustion does not count as inspecting an empty queue', () => {
  const report=sanitizeWorkerReport({ status:'skipped',reason:'busy',claim_attempts:3,busy_retry_exhausted:true });
  assert.equal(report.claim_attempts,3);
  assert.equal(report.busy_retry_exhausted,true);
  assert.equal(report.queue_observation,'not_confirmed');
  assert.equal(report.operational_acceptance,false);
});

test('verified schedule identity keeps the exact main workflow trust', async () => {
  const token=await signed({ event_name:'schedule' });
  const report=await permittedClaims(token,verify);
  assert.equal(report.status,'verified');
  assert.equal(report.claims.event_name,'schedule');
  assert.equal(report.claims.workflow_ref,OCR_WORKFLOW_REF);
  assert.equal(report.ocr_original_verified,false);
  assert.ok(!JSON.stringify(report).includes(token));
});
