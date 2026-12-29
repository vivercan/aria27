import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createLegalTestDb} from './legal-test-database.mjs';

const migration=await readFile(new URL('../../supabase/migrations/20261229034012_aurora_explicit_document_families.sql',import.meta.url),'utf8');
const db=await createLegalTestDb();
// Exercise coexistence with the already reviewed OCR schema; do not activate its worker.
const ocrMigration=await readFile(new URL('../../supabase/migrations/20261229033914_aurora_legal_ocr_oidc.sql',import.meta.url),'utf8');
await db.exec(ocrMigration);
const ocrDefinition=(await db.query("select pg_get_functiondef('aurora_legal_ocr_command(text,uuid,uuid,text,text,text,text,jsonb)'::regprocedure) definition")).rows[0].definition;
const title='Ley de los Trabajadores al Servicio de los Gobiernos Estatal y Municipales, así como de los Organismos Descentralizados del Estado de Hidalgo';
const family='family:mx-hid-trabajadores-servicio-decreto-45-1987';
const oldUrl='https://transparenciadocs.hidalgo.gob.mx/dependencias/salud/articulo69/fracc1/2do-t-22-fraccion01/15-LTSGEMOD.pdf';
const newUrl='https://www.aseh.gob.mx/consulta/leyes/33';
// These are identity-metadata fixtures copied from the read-only evidence, NOT downloaded
// originals or a test of actual PDF bytes. IDs and all records exist only in this PGlite DB.
const anchors=[
 {id:randomUUID(),url:oldUrl,hash:'2f2ba9e37df1eebac0dceda4f782342fb01a45df615baa29b556285e99a081b0',cut:'2022-04-12'},
 {id:randomUUID(),url:newUrl,hash:'ee8ec59c112b942ebf1673ef4847529b29c629cc78e021d7785de888a864ad2e',cut:'2026-07-08'},
];
const header=title+'\nInstituto de Estudios Legislativos\nLey publicada en el Periódico Oficial, el jueves 31 de diciembre de 1987.\nDECRETO No. 45\n';
async function insertDocument({id=randomUUID(),url,hash,title:label=title,body=header,cut='2026-07-08',review='revisado_abogado'}) {
 await db.query('insert into legal_sources(id,source_url,fetched_at,content_hash,source_content_hash,jurisdiction,name,type,url,status) values($1,$2,now(),$3,$3,$4,$5,$6,$2,$7)',[id,url,hash,'MX-HID',label,'ley_estatal','archived']);
 await db.query('insert into legal_documents(id,source_id,source_url,fetched_at,content_hash,source_content_hash,jurisdiction,title,version,published_date,last_amendment,storage_path,full_text,media_type,review_status) values($1,$1,$2,now(),$3,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[id,url,hash,'MX-HID',label,'isolated-identity-fixture','1987-12-31',cut,'legal-raw/originals/'+hash.slice(0,2)+'/'+hash+'.pdf',body,'application/pdf',review]);
 return id;
}
const count=async(table)=>Number((await db.query('select count(*) n from '+table)).rows[0].n);
const snapshot=async()=>(await db.query('select to_jsonb(d) document,to_jsonb(s) source from legal_documents d join legal_sources s on s.id=d.source_id order by d.id')).rows;
const catalog=async(id)=>(await db.query('select * from legal_document_catalog where id=$1',[id])).rows[0];
async function rejectedSeed() {
 await assert.rejects(db.exec(migration),/archived identity evidence is incomplete or changed/);
 await db.exec('rollback');
 assert.equal((await db.query("select to_regclass('public.legal_document_families') relation")).rows[0].relation,null);
}
// Partial known evidence is an error, not a silently guessed family.
await insertDocument(anchors[0]);
await rejectedSeed();
await insertDocument(anchors[1]);
for(const [column,bad,good] of [
 ['title','Same-looking but different title',title],
 ['content_hash','0'.repeat(64),anchors[0].hash],
 ['source_content_hash','0'.repeat(64),anchors[0].hash],
 ['published_date','1987-12-30','1987-12-31'],
 ['full_text',header.replace('No. 45','No. 46'),header],
 ['full_text',header.replace('Instituto de Estudios Legislativos','Other issuing body'),header],
 ['full_text',header.replace('31 de diciembre de 1987','30 de diciembre de 1987'),header],
]) {
 await db.query('update legal_documents set '+column+'=$2 where id=$1',[anchors[0].id,bad]);
 await rejectedSeed();
 await db.query('update legal_documents set '+column+'=$2 where id=$1',[anchors[0].id,good]);
}
await db.query('update legal_sources set source_url=$2 where id=$1',[anchors[0].id,'https://different.example.gob.mx/provenance.pdf']);
await rejectedSeed();
await db.query('update legal_sources set source_url=$2 where id=$1',[anchors[0].id,oldUrl]);
const before=await snapshot();
await db.exec(migration);
assert.deepEqual(await snapshot(),before,'archive source URL, byte hash, text, storage path and legal review are untouched');
assert.equal(await count('legal_document_families'),1);
assert.equal(await count('legal_document_family_sources'),2);
assert.equal((await db.query("select pg_get_functiondef('aurora_legal_ocr_command(text,uuid,uuid,text,text,text,text,jsonb)'::regprocedure) definition")).rows[0].definition,ocrDefinition);
assert.equal(await count('legal_ocr_requests'),0);
assert.equal(await count('legal_ocr_attempts'),0);
for(const anchor of anchors) {
 const row=await catalog(anchor.id);
 assert.equal(row.family_key,family);assert.equal(row.family_count,2);assert.equal(row.source_url,anchor.url);
 const evidence=(await db.query('select anchor_document_id,anchor_content_hash from legal_document_family_sources where source_url=$1',[anchor.url])).rows[0];
 assert.equal(evidence.anchor_document_id,anchor.id);assert.equal(evidence.anchor_content_hash,anchor.hash);
}
assert.equal(Number((await db.query('select count(*) n from legal_document_catalog where family_key=$1',[family])).rows[0].n),2);
// A new content hash at either curated URL inherits the family, never the review status.
const future=await insertDocument({url:oldUrl,hash:'3'.repeat(64),body:header+'A synthetic later paragraph.',review:'no_revisado'});
assert.equal((await catalog(future)).family_key,family);
assert.equal((await catalog(future)).family_count,3);
assert.equal((await catalog(future)).review_status,'no_revisado');
assert.equal(await count('legal_document_family_sources'),2);
// Equal catalog titles with different instruments/URLs remain separate without curation.
const sameTitle='Decreto de reforma LFT · | DOF 01-05-2026 | Word |';
const unrelatedA=await insertDocument({url:'https://example.gob.mx/different-decree-a.pdf',hash:'4'.repeat(64),title:sameTitle,body:'Instrument A'});
const unrelatedB=await insertDocument({url:'https://example.gob.mx/different-decree-b.pdf',hash:'5'.repeat(64),title:sameTitle,body:'Instrument B'});
assert.notEqual((await catalog(unrelatedA)).family_key,(await catalog(unrelatedB)).family_key);
assert.equal((await catalog(unrelatedA)).family_count,1);
const fallback=await insertDocument({url:'https://example.gob.mx/different-decree-a.pdf',hash:'6'.repeat(64),title:sameTitle,body:'Instrument A, later synthetic copy'});
assert.equal((await catalog(fallback)).family_key,(await catalog(unrelatedA)).family_key);
assert.equal((await catalog(unrelatedA)).family_count,2);
// Registry is invisible to browser roles and immutable to the application's service role.
const relations=['legal_document_families','legal_document_family_sources','legal_document_catalog'];
for(const role of ['anon','authenticated']) {
 await db.exec('set role '+role);
 for(const relation of relations) await assert.rejects(db.query('select * from '+relation),/permission denied/);
 await assert.rejects(db.query("insert into legal_document_family_sources(source_url,family_key,anchor_document_id,anchor_content_hash,evidence) values($1,$2,$3,$4,'{}')",['https://example.gob.mx/forged.pdf',family.slice(7),anchors[0].id,anchors[0].hash]),/permission denied/);
 await db.exec('reset role');
}
await db.exec('set role service_role');
assert.equal((await catalog(future)).family_count,3);
await assert.rejects(db.query("update legal_document_families set title='forged'"),/permission denied/);
await assert.rejects(db.query("delete from legal_document_family_sources"),/permission denied/);
await db.exec('reset role');
const security=(await db.query("select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('legal_document_families','legal_document_family_sources')")).rows;
assert.ok(security.every(row=>row.relrowsecurity));
assert.ok((await db.query("select reloptions from pg_class where relname='legal_document_catalog'")).rows[0].reloptions.includes('security_invoker=true'));
// Execute the existing backup inventory with the real family tables. No backup/cron
// production code changes are required: its legal_* catalog discovery includes both.
await db.exec("create table storage.objects(id uuid,bucket_id text,name text,version text,updated_at timestamptz,metadata jsonb,is_delete_marker boolean,archived_at timestamptz); create table aurora_documents(id uuid,storage_path text,content_sha256 text);");
await db.exec("insert into storage.objects select gen_random_uuid(),'legal-raw',regexp_replace(storage_path,'^legal-raw/',''),'isolated-fixture',now(),'{}',false,null from legal_documents");
for(const name of ['20261228044141_aurora_operational_health.sql','20261228050056_aurora_backup_catalog_paths.sql','20261228052023_aurora_backup_leases.sql','20261228052531_aurora_backup_verified_fields.sql']) {
 await db.exec(await readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
}
await db.exec("grant usage on schema storage to service_role; grant select on storage.objects,aurora_workspaces,aurora_accounts,aurora_documents to service_role");
const beforeBackup=await snapshot();
await db.exec('set role service_role');
const backupRun=(await db.query('select aurora_backup_begin($1,$2) result',[randomUUID(),'isolated-family-backup-contract'])).rows[0].result;
assert.equal(backupRun.claimed,true);
const backupItems=(await db.query('select kind,item_key,payload from aurora_backup_items where run_id=$1',[backupRun.id])).rows;
for(const [table,rows] of [['legal_document_families',1],['legal_document_family_sources',2]]) {
 const copied=backupItems.filter(item=>item.kind==='table'&&item.payload.table===table).flatMap(item=>item.payload.rows);
 assert.equal(copied.length,rows,table+' rows are covered by the existing inventory');
 assert.ok(copied.every(row=>row.family_key===family.slice(7)));
 const schema=backupItems.find(item=>item.kind==='schema').payload.tables.find(item=>item.table===table);
 assert.ok(schema&&schema.columns.some(column=>column.name==='family_key'));
 assert.ok(schema.constraints.some(constraint=>constraint.type==='p'));
}
const copiedSources=backupItems.find(item=>item.kind==='table'&&item.payload.table==='legal_document_family_sources').payload.rows;
assert.deepEqual(copiedSources.map(row=>row.anchor_content_hash).sort(),anchors.map(row=>row.hash).sort());
assert.equal((await db.query('select coverage_errors from aurora_backup_runs where id=$1',[backupRun.id])).rows[0].coverage_errors,0);
await db.exec('reset role');
assert.deepEqual(await snapshot(),beforeBackup);
await db.close();
// Empty development DBs are supported; no guessed association is inserted.
const empty=await createLegalTestDb();
await empty.exec(ocrMigration);
await empty.exec(migration);
assert.equal(Number((await empty.query('select count(*) n from legal_document_families')).rows[0].n),0);
await empty.close();
console.log(JSON.stringify({status:'passed',environment:'isolated PostgreSQL; identity metadata fixtures and synthetic records only',production_mutations:0,checks:['coexistence with reviewed OCR schema without activation','guarded real-family seed without hardcoded IDs','incomplete/mismatched evidence rollback','same family across URLs','same-title different-instrument rejection','future URL versions inherit family','exact-URL fallback','shared catalog/count/list key','archive text/hash/URL/storage/review preserved','anon/authenticated denial','service-role read-only registry','RLS and invoker view','existing backup includes family rows and schema under service role','empty dev archive']}));
