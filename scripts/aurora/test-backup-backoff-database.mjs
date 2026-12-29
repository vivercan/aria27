/** Actual PostgreSQL contracts for fast backup cadence with per-item recovery delay. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const firstWorker = '00000000-0000-4000-8000-000000000101';
const nextWorker = '00000000-0000-4000-8000-000000000102';
const migration = '20261229040308_aurora_backup_retry_backoff.sql';
const apply = async name => db.exec(await readFile(new URL('../../supabase/migrations/' + name, import.meta.url), 'utf8'));
try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema storage;
    create table storage.objects(id uuid,bucket_id text,name text,version text,updated_at timestamptz,metadata jsonb,is_delete_marker boolean,archived_at timestamptz);
    create table legal_documents(id uuid,storage_path text,content_hash text);
    create table aurora_documents(id uuid,storage_path text,content_sha256 text);
    create table template_catalog(id uuid,file_path text,content_hash text);
    create table legal_refresh_sources(id uuid,last_original_storage_path text,last_original_hash text);
    create table aurora_candidates(id uuid primary key,workspace_id uuid,name text);
    create table aurora_empty(id uuid primary key);
    insert into aurora_candidates values(gen_random_uuid(),gen_random_uuid(),'SYNTHETIC ORIGINAL');
    insert into legal_documents values(gen_random_uuid(),'legal-raw/synthetic.pdf',repeat('a',64));
    insert into storage.objects values(gen_random_uuid(),'legal-raw','synthetic.pdf','synthetic-v1',now(),'{}',false,null);
    create function refuse_original_write() returns trigger language plpgsql as $guard$
      begin raise exception 'Original mutation forbidden in backup backoff test'; end $guard$;
    create trigger original_guard before insert or update or delete on storage.objects for each statement execute function refuse_original_write();
    do $guard$ declare original text; begin
      foreach original in array array['legal_documents','aurora_documents','template_catalog','legal_refresh_sources','aurora_candidates','aurora_empty'] loop
        execute format('create trigger original_guard before insert or update or delete on public.%I for each statement execute function refuse_original_write()',original);
      end loop;
    end $guard$;`);
  const originals = async () => (await db.query(`select jsonb_build_object(
    'files',(select jsonb_agg(to_jsonb(o) order by id) from storage.objects o),
    'legal',(select jsonb_agg(to_jsonb(d) order by id) from legal_documents d),
    'candidates',(select jsonb_agg(to_jsonb(c) order by id) from aurora_candidates c)) value`)).rows[0].value;
  const beforeOriginals = await originals();
  for (const name of [
    '20261228044141_aurora_operational_health.sql',
    '20261228050056_aurora_backup_catalog_paths.sql',
    '20261228052023_aurora_backup_leases.sql',
    '20261228052531_aurora_backup_verified_fields.sql',
  ]) await apply(name);
  const begin = async worker => (await db.query('select aurora_backup_begin($1,$2) result',[worker,'synthetic-backoff'])).rows[0].result;
  const cut = await begin(firstWorker);
  const items = (await db.query('select * from aurora_backup_items where run_id=$1 order by id',[cut.id])).rows;
  const [legacyFailed, healthy, failed, interrupted, exhausted] = items.filter(item => item.kind === 'table');
  assert.ok(exhausted);
  await db.query("update aurora_backup_items set status='error',attempts=1,last_error='copy_failed' where id=$1",[legacyFailed.id]);
  await db.query("update aurora_backup_items set status='error',attempts=3,last_error='copy_failed' where id=$1",[exhausted.id]);
  const beforeMigration = (await db.query('select clock_timestamp()::text value')).rows[0].value;
  await apply(migration);
  const backfilled = (await db.query(`select attempts,
    next_attempt_at >= $2::timestamptz+interval '20 minutes' and next_attempt_at <= clock_timestamp()+interval '20 minutes' as full_wait
    from aurora_backup_items where id=$1`,[legacyFailed.id,beforeMigration])).rows[0];
  assert.equal(backfilled.attempts,1);
  assert.equal(backfilled.full_wait,true);
  assert.equal((await db.query('select next_attempt_at from aurora_backup_items where id=$1',[healthy.id])).rows[0].next_attempt_at,null);

  const batch = async () => (await db.query('select * from aurora_backup_batch($1)',[cut.id])).rows;
  const included = (rows,item) => rows.some(row => String(row.id) === String(item.id));
  const claim = async (worker,item) => {
    const before = (await db.query('select clock_timestamp()::text value')).rows[0].value;
    const accepted = (await db.query('select aurora_backup_claim_item($1,$2,$3) ok',[cut.id,worker,item.id])).rows[0].ok;
    if (accepted) {
      const timing = (await db.query(`select next_attempt_at >= $2::timestamptz+interval '20 minutes'
        and next_attempt_at <= clock_timestamp()+interval '20 minutes' as exact_wait
        from aurora_backup_items where id=$1`,[item.id,before])).rows[0];
      assert.equal(timing.exact_wait,true);
    }
    return accepted;
  };
  const checkpoint = async (worker,item,result) => (await db.query('select aurora_backup_checkpoint_item($1,$2,$3,$4) ok',[cut.id,worker,item.id,JSON.stringify(result)])).rows[0].ok;
  const verified = (worker,item) => ({ status:'verified',backup_path:`aurora-v1/${cut.id}/items/${item.id}-${worker}.json`,sha256:'a'.repeat(64),size_bytes:1,verified_at:new Date().toISOString() });
  const makeDue = item => db.query("update aurora_backup_items set next_attempt_at=clock_timestamp()-interval '1 millisecond' where id=$1",[item.id]);
  const fullWait = async item => {
    const state = (await db.query(`select attempts,status,last_error,next_attempt_at>clock_timestamp()+interval '19 minutes' and next_attempt_at<=clock_timestamp()+interval '20 minutes' as waiting
      from aurora_backup_items where id=$1`,[item.id])).rows[0];
    assert.equal(state.waiting,true);
    return state;
  };

  // A legacy failure is cooled down while fresh items remain eligible.
  const ready = await batch();
  assert.equal(included(ready,legacyFailed),false);
  assert.equal(included(ready,exhausted),false);
  assert.equal(included(ready,healthy),true);
  assert.equal(await claim(firstWorker,legacyFailed),false);
  assert.equal(await claim(firstWorker,healthy),true);
  assert.equal((await fullWait(healthy)).attempts,1);
  // The successful in-flight checkpoint MUST work while next_attempt_at is future.
  assert.equal(await checkpoint(firstWorker,healthy,verified(firstWorker,healthy)),true);
  assert.equal(included(await batch(),healthy),false);
  assert.equal(await claim(firstWorker,healthy),false);

  // A copy error retains its attempt and cannot consume another at fast cadence.
  assert.equal(await claim(firstWorker,failed),true);
  assert.equal(await checkpoint(firstWorker,failed,{status:'error',last_error:'copy_failed'}),true);
  assert.equal((await fullWait(failed)).attempts,1);
  assert.equal(await claim(firstWorker,failed),false);
  assert.equal(included(await batch(),failed),false);
  assert.equal(included(await batch(),interrupted),true);
  // Model the final minute of the wait, then its expiry, in isolated staging data.
  await db.query("update aurora_backup_items set next_attempt_at=clock_timestamp()+interval '1 minute' where id=$1",[failed.id]);
  assert.equal(await claim(firstWorker,failed),false);
  await makeDue(failed);
  assert.equal(included(await batch(),failed),true);
  assert.equal(await claim(firstWorker,failed),true);
  assert.equal((await fullWait(failed)).attempts,2);
  assert.equal(await checkpoint(firstWorker,failed,{status:'error',last_error:'copy_failed'}),true);
  assert.equal(await claim(firstWorker,failed),false);
  await makeDue(failed);
  assert.equal(await claim(firstWorker,failed),true);
  assert.equal((await fullWait(failed)).attempts,3);
  await makeDue(failed);
  assert.equal(await claim(firstWorker,failed),false);
  assert.equal(included(await batch(),failed),false);

  // An interrupted copy has exactly the same wait, even after the lease changes.
  assert.equal(await claim(firstWorker,interrupted),true);
  const cutShort = await fullWait(interrupted);
  assert.equal(cutShort.last_error,'copy_interrupted');
  await db.query("update aurora_backup_runs set lease_until=clock_timestamp()-interval '1 second' where id=$1",[cut.id]);
  assert.equal(await checkpoint(firstWorker,interrupted,verified(firstWorker,interrupted)),false);
  const resumed = await begin(nextWorker);
  assert.equal(resumed.id,cut.id);
  assert.equal(await claim(nextWorker,interrupted),false);
  assert.equal(included(await batch(),interrupted),false);
  await makeDue(interrupted);
  assert.equal(await claim(nextWorker,interrupted),true);
  assert.equal((await fullWait(interrupted)).attempts,2);
  assert.equal(await checkpoint(firstWorker,interrupted,verified(firstWorker,interrupted)),false);
  assert.equal(await checkpoint(nextWorker,interrupted,verified(nextWorker,interrupted)),true);

  // The worker's existing retryable count includes cooling items: no premature close.
  const waiting = (await db.query("select count(*)::int n from aurora_backup_items where run_id=$1 and status<>'verified' and attempts<3 and next_attempt_at>now()",[cut.id])).rows[0].n;
  assert.ok(waiting > 0);
  const retryable = (await db.query("select count(*)::int n from aurora_backup_items where run_id=$1 and status<>'verified' and attempts<3",[cut.id])).rows[0].n;
  assert.ok(retryable >= waiting);
  assert.equal((await begin(nextWorker)).id,cut.id);
  assert.equal((await db.query('select count(*)::int n from aurora_backup_items where run_id=$1',[cut.id])).rows[0].n,items.length);
  assert.equal((await db.query('select status from aurora_backup_runs where id=$1',[cut.id])).rows[0].status,'running');
  assert.deepEqual(await originals(),beforeOriginals);

  for (const role of ['anon','authenticated']) {
    await db.exec('set role ' + role);
    await assert.rejects(db.query('select * from aurora_backup_batch($1)',[cut.id]),/permission denied/);
    await assert.rejects(db.query('select aurora_backup_claim_item($1,$2,$3)',[cut.id,nextWorker,legacyFailed.id]),/permission denied/);
    await db.exec('reset role');
  }
  const checks = ['legacy error full wait','fresh item progress','success checkpoint during wait','no early retry','due retry','twenty-minute wait on each failure','three-attempt cap','interruption cooldown','expired-owner rejection','successor recovery','cooling items remain retryable','same-cut deduplication','originals unchanged','private RPC permissions'];
  console.log(JSON.stringify({ passed:checks.length,environment:'isolated PostgreSQL/PGlite',production_mutations:0,checks }));
} finally {
  await db.close();
}
