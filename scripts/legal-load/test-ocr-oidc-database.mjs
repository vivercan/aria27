import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { restoreLogicalCut } from '../aurora/restore-backup-isolated.mjs';
import { createLegalTestDb } from '../aurora/legal-test-database.mjs';

const db = await createLegalTestDb();
await db.exec(await readFile(new URL('../../supabase/migrations/20261228050339_aurora_legal_ocr_backoff.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../../supabase/migrations/20261229033914_aurora_legal_ocr_oidc.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../../supabase/migrations/20261229042959_aurora_legal_ocr_schedule_summary.sql', import.meta.url), 'utf8'));
const owner = '00000000-0000-4000-8000-000000000010';
const ids = ['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'];
const originals = [0,1,2].map(i => new TextEncoder().encode('%PDF-synthetic-archived-' + i));
const digest = data => createHash('sha256').update(data).digest('hex');
const hashes = originals.map(digest);
let runKey = 'github-ocr-1234-1', sequence = 0;
const make = (command, data = {}) => {
  const request = randomUUID(), jti = 'synthetic-' + (++sequence);
  const bodyHash = createHash('sha256').update(JSON.stringify({ command, data, request })).digest('hex');
  return [runKey, owner, request, jti, bodyHash, command, 'manual', data];
};
const send = async args => (await db.query('select aurora_legal_ocr_command($1,$2,$3,$4,$5,$6,$7,$8) result', args)).rows[0].result;
const call = (command, data) => send(make(command, data));
const setSource = async (i, extra = '') => {
  const id = ids[i], hash = hashes[i];
  await db.query(`insert into legal_refresh_sources(id,source_url,title,jurisdiction,kind,config,status,error_code,last_original_hash,last_original_storage_path,last_original_archived_at)
    values($1,$2,'Synthetic OCR','MX','document',$3,'retry','original_archived_ocr_pending',$4,$5,now()-interval '1 day')`,
    [id, 'https://www.imss.gob.mx/synthetic-' + i + '.pdf', { pdf: true, required_text: ['Seguro social'] }, hash, 'legal-raw/originals/' + hash.slice(0,2) + '/' + hash + '.pdf']);
  if (extra) await db.exec(extra);
};
const extraction = i => {
  const text = 'Seguro social: extracción sintética literal';
  return { source_id: ids[i], content_hash: hashes[i], full_text: text, ocr: true,
    source_record_id: '00000000-0000-4000-8000-00000000002' + i,
    document_id: '00000000-0000-4000-8000-00000000003' + i,
    quality: { search_text: text, pages_count: 1, flagged_pages: [1], missing_metadata: [], issues: [], analyzer_version: 1 },
    pages: [{ page_number: 1, text, search_text: text, ocr_applied: true, issues: [{ code: 'ocr_requires_review' }] }] };
};
const count = async table => Number((await db.query('select count(*) n from ' + table)).rows[0].n);

try {
  for (const role of ['anon','authenticated']) {
    assert.equal((await db.query("select has_function_privilege($1,'aurora_legal_ocr_command(text,uuid,uuid,text,text,text,text,jsonb)','execute') allowed",[role])).rows[0].allowed, false);
    for (const table of ['legal_ocr_requests','legal_ocr_attempts']) {
      assert.equal((await db.query("select has_table_privilege($1,$2,'select,insert,update,delete') allowed",[role,table])).rows[0].allowed,false);
    }
  }
  assert.equal(Number((await db.query("select count(*) n from pg_class where relname in ('legal_ocr_requests','legal_ocr_attempts') and relrowsecurity")).rows[0].n),2);
  await setSource(0);
  const beginning = make('begin');
  const claim = await send(beginning);
  assert.equal(claim.claimed, true);
  assert.deepEqual(await send(beginning),claim);
  await assert.rejects(send([...beginning.slice(0,4),'f'.repeat(64),...beginning.slice(5)]), /replay differs/);
  const reuse = make('next'); reuse[3] = beginning[3];
  await assert.rejects(send(reuse), /already consumed/);
  assert.equal(await count('legal_ocr_requests'),1);
  const nextCommand = make('next');
  const assigned = await send(nextCommand);
  assert.equal(assigned.source.id,ids[0]);
  assert.deepEqual(await send(nextCommand),assigned);
  assert.equal(await count('legal_ocr_requests'),2);

  const bad = extraction(0); bad.pages[0].text = 'altered';
  await assert.rejects(call('complete',bad), /reconstruct/);
  assert.equal(await count('legal_documents'),0);
  assert.equal(await count('legal_sources'),0);
  assert.equal(await count('legal_refresh_events'),0);

  const completion = make('complete', extraction(0));
  const imported = await send(completion);
  assert.equal(imported.outcome,'imported');
  assert.deepEqual(await send(completion),imported);
  assert.equal((await call('complete',extraction(0))).already_recorded,true);
  assert.equal(await count('legal_documents'),1);
  assert.equal(await count('legal_refresh_events'),1);
  const document = (await db.query('select * from legal_documents')).rows[0];
  assert.equal(document.review_status,'no_revisado');
  assert.equal(document.full_text,extraction(0).full_text);
  assert.equal(document.content_hash,hashes[0]);
  assert.equal(document.source_content_hash,hashes[0]);
  assert.equal(document.published_date,null);
  assert.equal(document.effective_date,null);
  assert.equal((await call('next')).source,null);
  const manualSummary = (await call('finish')).summary;
  assert.equal(manualSummary.imported,1);
  assert.equal(manualSummary.trigger,'manual');
  assert.equal(manualSummary.advanced_ocr_scheduled,false);
  assert.equal((await call('begin')).reason,'finished');

  // Same bytes from a mirror preserve an existing reviewed original and text.
  await setSource(1);
  await db.query(`insert into legal_sources(id,source_url,fetched_at,content_hash,jurisdiction,name,type,url,status,review_status)
    values($1,'https://www.imss.gob.mx/reviewed.pdf',now(),$2,'MX','Reviewed','official','https://www.imss.gob.mx/reviewed.pdf','descargado','revisado_abogado')`,
    ['00000000-0000-4000-8000-000000000090',hashes[1]]);
  await db.query(`insert into legal_documents(id,source_id,source_url,fetched_at,content_hash,jurisdiction,title,version,storage_path,full_text,ocr,media_type,review_status)
    values($1,$2,'https://www.imss.gob.mx/reviewed.pdf',now(),$3,'MX','Reviewed','1',$4,'Seguro social revisado: conservar literalmente',true,'application/pdf','revisado_abogado')`,
    ['00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000090',hashes[1],'legal-raw/originals/'+hashes[1].slice(0,2)+'/'+hashes[1]+'.pdf']);
  runKey = 'github-ocr-1235-1';
  await call('begin'); await call('next');
  assert.equal((await call('complete',extraction(1))).outcome,'unchanged');
  assert.equal(await count('legal_documents'),2);
  const reviewed = (await db.query("select full_text,review_status from legal_documents where content_hash=$1",[hashes[1]])).rows[0];
  assert.deepEqual(reviewed,{ full_text:'Seguro social revisado: conservar literalmente',review_status:'revisado_abogado' });
  assert.equal(await count('legal_document_quality'),1);
  await call('finish');

  // A stale worker cannot commit after the shared lease has expired.
  await setSource(2);
  runKey = 'github-ocr-1236-1';
  await call('begin'); await call('next');
  await db.exec("update legal_refresh_control set lease_until=now()-interval '1 second'");
  await assert.rejects(call('complete',extraction(2)),/lease lost/);
  assert.equal(await count('legal_documents'),2);
  // Recovery retries a still-preserved pending original; three failures cap work.
  for (let attempt = 1; attempt <= 3; attempt++) {
    runKey = 'github-ocr-' + (1236 + attempt) + '-1';
    await call('begin');
    await db.exec("update legal_ocr_attempts set next_attempt_at=now()-interval '1 second'");
    assert.equal((await call('next')).source.id,ids[2]);
    const result = await call('fail',{ source_id:ids[2],content_hash:hashes[2],error_code:'extraction_timeout' });
    assert.equal(result.outcome,attempt === 3 ? 'blocked' : 'retry');
    await call('finish');
  }
  assert.equal((await db.query('select attempts from legal_ocr_attempts')).rows[0].attempts,3);
  assert.equal((await db.query('select last_original_hash,last_original_storage_path,status from legal_refresh_sources where id=$1',[ids[2]])).rows[0].last_original_hash,hashes[2]);
  assert.equal(await count('legal_documents'),2);

  runKey = 'github-ocr-1300-1';
  await call('begin');
  assert.equal((await call('finish',{ failed:true })).summary.worker_failed,true);
  assert.deepEqual((await db.query('select status,error_code from legal_refresh_runs where run_key=$1',[runKey])).rows[0],
    { status:'failed',error_code:'ocr_worker_interrupted' });

  // A confirmed busy response is immutable; a fresh request in the same GitHub
  // run can acquire after the digital worker finishes without touching its lease.
  const digitalOwner = '00000000-0000-4000-8000-000000000099';
  const digital = (await db.query('select aurora_legal_refresh_begin($1,$2,$3) result',
    ['synthetic-digital',digitalOwner,'schedule'])).rows[0].result;
  runKey = 'github-ocr-1400-1';
  const busy = make('begin'); busy[6] = 'schedule';
  assert.equal((await send(busy)).reason,'busy');
  assert.equal((await db.query('select owner from legal_refresh_control')).rows[0].owner,digitalOwner);
  assert.equal((await db.query('select count(*)::int n from legal_refresh_runs where run_key=$1',[runKey])).rows[0].n,0);
  assert.equal((await db.query('select aurora_legal_refresh_finish($1,$2,$3,$4) finished',
    [digital.run_id,digitalOwner,'success',{}])).rows[0].finished,true);
  assert.equal((await send(busy)).reason,'busy');
  const scheduledBegin = make('begin'); scheduledBegin[6] = 'schedule';
  assert.equal((await send(scheduledBegin)).claimed,true);
  const scheduledNext = make('next'); scheduledNext[6] = 'schedule';
  assert.equal((await send(scheduledNext)).source,null);
  const scheduledFinish = make('finish'); scheduledFinish[6] = 'schedule';
  const scheduledSummary = (await send(scheduledFinish)).summary;
  assert.equal(scheduledSummary.trigger,'schedule');
  assert.equal(scheduledSummary.advanced_ocr_scheduled,true);
  assert.equal(scheduledSummary.processed,0);
  assert.equal((await db.query('select owner from legal_refresh_control')).rows[0].owner,null);
  assert.equal(await count('legal_documents'),2);

  // Exercise the existing automatic backup inventory and real isolated restore.
  await db.exec(`create table storage.objects(id uuid,bucket_id text,name text,version text,updated_at timestamptz,metadata jsonb,is_delete_marker boolean,archived_at timestamptz);
    create table aurora_documents(id uuid,storage_path text,content_sha256 text);`);
  const originalByPath = new Map();
  for (let i = 0; i < hashes.length; i++) {
    const path = 'originals/' + hashes[i].slice(0,2) + '/' + hashes[i] + '.pdf';
    originalByPath.set(path,originals[i]);
    await db.query("insert into storage.objects values($1,'legal-raw',$2,'synthetic-v1',now(),'{}',false,null)",[randomUUID(),path]);
  }
  for (const migration of ['20261228044141_aurora_operational_health.sql','20261228050056_aurora_backup_catalog_paths.sql']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+migration,import.meta.url),'utf8'));
  }
  const backup = (await db.query('select aurora_backup_begin($1,$2) result',[owner,'synthetic-ocr-oidc'])).rows[0].result;
  const items = (await db.query('select * from aurora_backup_items where run_id=$1 order by id',[backup.id])).rows;
  const schema = items.find(item => item.kind === 'schema').payload;
  assert.equal((await db.query('select coverage_errors from aurora_backup_runs where id=$1',[backup.id])).rows[0].coverage_errors,0);
  for (const table of ['legal_ocr_requests','legal_ocr_attempts']) {
    assert.ok(schema.tables.some(item => item.table === table));
    const rows = items.filter(item => item.kind === 'table' && item.payload.table === table).flatMap(item => item.payload.rows);
    assert.equal(rows.length,await count(table));
  }
  const attemptSchema = schema.tables.find(item => item.table === 'legal_ocr_attempts');
  assert.ok(attemptSchema.constraints.some(item => item.type === 'f' && item.reference_table.replace(/^public\\./,'') === 'legal_refresh_sources'));
  const copies = new Map();
  const entries = items.map(item => {
    const bytes = item.kind === 'file' ? originalByPath.get(item.source_path) : new TextEncoder().encode(JSON.stringify(item.payload));
    assert.ok(bytes);
    copies.set(item.id,bytes);
    return { id:item.id,kind:item.kind,status:'verified',source_bucket:item.source_bucket,source_path:item.source_path,
      sha256:digest(bytes),size_bytes:bytes.length };
  });
  const directory = await mkdtemp(join(tmpdir(),'aurora-ocr-restore-'));
  try {
    const report = await restoreLogicalCut({ format:'aurora-backup-v1',status:'complete',run_id:backup.id,item_count:entries.length,entries },
      async entry => copies.get(entry.id),join(directory,'restored'));
    assert.equal(report.production_writes,0);
    assert.equal(report.counts.legal_ocr_requests,await count('legal_ocr_requests'));
    assert.equal(report.counts.legal_ocr_attempts,1);
    assert.equal(report.files,3);
    assert.ok(!report.external_dependencies.some(item => item.table.startsWith('legal_ocr_')));
    const restored = new PGlite(join(directory,'restored','postgres'));
    try {
      assert.equal((await restored.query('select attempts from legal_ocr_attempts')).rows[0].attempts,3);
      assert.equal((await restored.query('select count(*)::int n from legal_ocr_requests')).rows[0].n,await count('legal_ocr_requests'));
    } finally { await restored.close(); }
  } finally { await rm(directory,{recursive:true,force:true}); }

  console.log(JSON.stringify({ status:'passed', environment:'isolated PostgreSQL/PGlite; synthetic originals only',
    verified:['permissions','RLS','single-use token/retry idempotence','transaction rollback','immutable original metadata','reviewed mirror deduplication','expired lease','recovery','three-attempt limit','automatic OCR table backup','OCR dependency restoration','original byte restoration','interrupted worker failure status','busy reacquisition without lease interference','verified schedule summary with empty queue'],
    production_writes:0 }));
} finally { await db.close(); }
