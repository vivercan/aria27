import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createLegalTestDb } from '../aurora/legal-test-database.mjs';

const db = await createLegalTestDb();
await db.exec(await readFile(new URL('../../supabase/migrations/20261228050339_aurora_legal_ocr_backoff.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../../supabase/migrations/20261229033914_aurora_legal_ocr_oidc.sql', import.meta.url), 'utf8'));
const owner = '00000000-0000-4000-8000-000000000010';
const ids = ['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'];
const hashes = ['a'.repeat(64), 'b'.repeat(64), 'c'.repeat(64)];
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
  assert.equal((await call('next')).source.id,ids[0]);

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
  assert.equal((await call('finish')).summary.imported,1);
  assert.equal((await call('begin')).reason,'finished');

  // Same bytes from a mirror preserve an existing reviewed original and text.
  await setSource(1);
  await db.query(`insert into legal_sources(id,source_url,fetched_at,content_hash,jurisdiction,name,type,url,status,review_status)
    values($1,'https://www.imss.gob.mx/reviewed.pdf',now(),$2,'MX','Reviewed','official','https://www.imss.gob.mx/reviewed.pdf','descargado','revisado_abogado')`,
    ['00000000-0000-4000-8000-000000000090',hashes[1]]);
  await db.query(`insert into legal_documents(id,source_id,source_url,fetched_at,content_hash,jurisdiction,title,version,storage_path,full_text,ocr,media_type,review_status)
    values($1,$2,'https://www.imss.gob.mx/reviewed.pdf',now(),$3,'MX','Reviewed','1',$4,'Seguro social revisado: conservar literalmente',true,'application/pdf','revisado_abogado')`,
    ['00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000090',hashes[1],'legal-raw/originals/bb/'+hashes[1]+'.pdf']);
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
  console.log(JSON.stringify({ status:'passed', environment:'isolated PostgreSQL/PGlite; synthetic originals only',
    verified:['permissions','RLS','single-use token/retry idempotence','transaction rollback','immutable original metadata','reviewed mirror deduplication','expired lease','recovery','three-attempt limit'],
    production_writes:0 }));
} finally { await db.close(); }
