/** Sanitized execution evidence. CI imports helpers and uses synthetic fixtures. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { decodeJwt } from 'jose';
import { OCR_WORKER_AUDIENCE, verifyOcrIdentity } from '../../src/lib/aurora/legal-ocr-identity.ts';

const DIRECTORY = '_local/legal-ocr-oidc';
const CLAIMS = ['iss','aud','sub','repository','repository_id','repository_owner','repository_owner_id',
  'ref','ref_type','workflow_ref','event_name','run_id','run_attempt'];
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const HASH = /^[a-f0-9]{64}$/;
const base = check => ({ format: 'aurora-ocr-acceptance-v1', check, operational_acceptance: false, ocr_original_verified: false });

async function boundedJson(response, maxBytes) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('invalid_response');
  const chunks = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) { await reader.cancel(); throw new Error('invalid_response'); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { reader.releaseLock(); }
}

export async function probeAnonymous(fetcher = fetch) {
  const response = await fetcher(OCR_WORKER_AUDIENCE, { method: 'POST', body: '{}', redirect: 'manual', credentials: 'omit',
    headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000) });
  let body;
  try { body = await boundedJson(response, 2048); } catch { body = {}; }
  const accepted = response.status === 401 && body.error === 'unauthorized';
  const disabled = response.status === 503 && body.error === 'worker_disabled';
  return { ...base('anonymous'), status: accepted ? 'authentication_required' : disabled ? 'worker_disabled' : 'unexpected_response',
    http_status: response.status, anonymous_denied: accepted, passed: accepted };
}

/** Only summarize a token AFTER the same verifier used by the endpoint approves it. */
export async function permittedClaims(token, verifier = verifyOcrIdentity) {
  await verifier(token);
  const payload = decodeJwt(token);
  const claims = Object.fromEntries(CLAIMS.filter(key => typeof payload[key] === 'string').map(key => [key, payload[key]]));
  return { ...base('github_identity'), status: 'verified', claims,
    lifetime_seconds: payload.exp - payload.iat, age_seconds: Math.floor(Date.now()/1000) - payload.iat,
    server_authentication_proven: false };
}

export async function collectClaims(fetcher = fetch, env = process.env) {
  const url = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL || '');
  const requestToken = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.actions.githubusercontent.com') ||
      url.username || url.password || (url.port && url.port !== '443') || !requestToken) throw new Error('oidc_unavailable');
  url.searchParams.set('audience', OCR_WORKER_AUDIENCE);
  const response = await fetcher(url, { method: 'GET', redirect: 'manual',
    headers: { Authorization: 'Bearer ' + requestToken }, signal: AbortSignal.timeout(15000) });
  if (response.status !== 200) throw new Error('oidc_unavailable');
  const token = (await boundedJson(response, 24000)).value;
  if (typeof token !== 'string' || token.length > 16000 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) {
    throw new Error('oidc_unavailable');
  }
  // Token stays in this process: never printed, exported, written or uploaded.
  return permittedClaims(token);
}

const identifier = value => typeof value === 'string' && UUID.test(value) ? value : null;
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= 100000 ? value : undefined;
export function sanitizeWorkerReport(input) {
  if (!input || !['finished','failed','skipped'].includes(input.status)) throw new Error('invalid_report');
  const output = { ...base('worker'), status: input.status, worker_report_present: true };
  const run = identifier(input.run_id);
  if (run) output.run_id = run;
  if (Number.isSafeInteger(input.claim_attempts) && input.claim_attempts >= 1 && input.claim_attempts <= 3) {
    output.claim_attempts = input.claim_attempts;
  }
  if (input.status === 'skipped' && input.reason === 'busy') {
    output.busy_retry_exhausted = input.busy_retry_exhausted === true && output.claim_attempts === 3;
  }
  if (input.status === 'skipped') output.reason = ['busy','finished'].includes(input.reason) ? input.reason : 'unspecified';
  if (input.status === 'failed') output.error_code = 'worker_failed';
  if (input.summary && typeof input.summary === 'object') {
    const summary = {};
    for (const key of ['imported','unchanged','retry','blocked','processed']) {
      const value = count(input.summary[key]);
      if (value !== undefined) summary[key] = value;
    }
    if (typeof input.summary.worker_failed === 'boolean') summary.worker_failed = input.summary.worker_failed;
    if (input.summary.runtime === 'github-oidc-ocr') summary.runtime = 'github-oidc-ocr';
    // The server derives the run trigger from verified GitHub identity.
    if (['manual','schedule'].includes(input.summary.trigger)) summary.trigger = input.summary.trigger;
    summary.advanced_ocr_scheduled = summary.trigger === 'schedule' && input.summary.advanced_ocr_scheduled === true;
    output.summary = summary;
  }
  output.results = [];
  for (const item of Array.isArray(input.results) ? input.results.slice(0,20) : []) {
    if (!item || typeof item !== 'object') continue;
    const row = {};
    for (const field of ['source_id','document_id']) {
      const value = identifier(item[field]);
      if (value) row[field] = value;
    }
    if (typeof item.content_hash === 'string' && HASH.test(item.content_hash)) row.content_hash = item.content_hash;
    if (['imported','unchanged','retry','blocked'].includes(item.outcome)) row.outcome = item.outcome;
    if (['no_revisado','revisado_abogado'].includes(item.review_status)) row.review_status = item.review_status;
    if (typeof item.already_recorded === 'boolean') row.already_recorded = item.already_recorded;
    if (Object.keys(row).length) output.results.push(row);
  }
  output.queue_observation = output.status === 'finished' && output.summary?.processed === 0 ? 'empty' :
    output.status === 'finished' ? 'processed_requires_review' : 'not_confirmed';
  return output;
}

export async function workerReport(read = readFile) {
  let raw;
  try { raw = await read(DIRECTORY + '/report.json', 'utf8'); }
  catch (error) {
    if (error?.code === 'ENOENT') return { ...base('worker'), status:'not_run', worker_report_present:false };
    throw new Error('report_unavailable');
  }
  if (Buffer.byteLength(raw) > 64000) throw new Error('invalid_report');
  return sanitizeWorkerReport(JSON.parse(raw));
}

async function emit(check, report) {
  await mkdir(DIRECTORY, { recursive:true });
  await writeFile(DIRECTORY + '/acceptance-' + check + '.json', JSON.stringify(report,null,2) + '\n', { mode:0o600 });
  console.log('AURORA_OCR_ACCEPTANCE ' + JSON.stringify(report));
}

async function main() {
  const mode = process.argv[2];
  if (!['claims','anonymous','report'].includes(mode)) {
    console.error('OCR acceptance mode must be claims, anonymous or report.'); process.exitCode=1; return;
  }
  const check = mode === 'claims' ? 'github_identity' : mode === 'report' ? 'worker' : 'anonymous';
  try {
    const report = mode === 'claims' ? await collectClaims() : mode === 'anonymous' ? await probeAnonymous() : await workerReport();
    await emit(check,report);
    if (mode === 'anonymous' && !report.passed) process.exitCode=1;
  } catch {
    // Never emit exception messages, JWTs, JTI, tokens, URLs or upstream bodies.
    const report = { ...base(check), status:'failed', error_code:'acceptance_check_failed', raw_error_recorded:false };
    try { await emit(check,report); } catch { console.error('OCR acceptance evidence could not be written.'); }
    process.exitCode=1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) await main();
