import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create table legal_documents(id uuid primary key,source_url text,content_hash text,full_text text,fetched_at timestamptz,review_status text,published_date date,last_amendment date);
create table legal_document_quality(id uuid primary key,missing_metadata text[],issues jsonb);`);
await db.exec(await readFile(new URL('../../supabase/migrations/20261228051726_aurora_legal_metadata_evidence.sql',import.meta.url),'utf8'));
const hash='a'.repeat(64),url='https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf';
const pub='Nueva Ley publicada en el Diario Oficial de la Federación el 1º de abril de 2000';
const reform='Última Reforma DOF 15-01-2026',text='LEY SINTÉTICA\n'+pub+'\n'+reform+'\nArtículo 1.- Prueba.';
const evidence={published_date:{value_date:'2000-04-01',quote:pub},last_amendment:{value_date:'2026-01-15',quote:reform}};
let sequence=0;
async function document(extra={}) {
 const id='00000000-0000-4000-8000-'+String(++sequence).padStart(12,'0');
 await db.query('insert into legal_documents values($1,$2,$3,$4,$5,$6,$7,$8)',[id,extra.url||url,hash,extra.text||text,'2026-12-27T00:00:00Z',extra.review||'no_revisado',extra.published||null,extra.amendment||null]);return id;
}
async function complete(id,body=evidence,digest=hash) {return (await db.query('select aurora_legal_complete_metadata($1,$2,$3) result',[id,digest,body])).rows[0].result;}
const id=await document();
await assert.rejects(complete(id,{effective_date:{value_date:'2000-04-01',quote:pub}}),/Unsupported metadata fields/);
await assert.rejects(complete(id,evidence,'b'.repeat(64)),/Original changed/);
await assert.rejects(complete(id,{published_date:{value_date:'2000-04-01',quote:pub+' not in original'}}),/Literal header/);
await assert.rejects(complete(id,{published_date:{value_date:'2000-04-02',quote:pub}}),/differs from/);
const future=await document({text:'Última Reforma DOF 01-01-2030'});
await assert.rejects(complete(future,{last_amendment:{value_date:'2030-01-01',quote:'Última Reforma DOF 01-01-2030'}}),/differs from/);
const unsupported=await document({url:'https://www.imss.gob.mx/manual.pdf'});
await assert.rejects(complete(unsupported),/Unsupported metadata source/);
const reviewed=await document({review:'revisado_abogado'});
assert.equal((await complete(reviewed)).skipped,'human_reviewed');
assert.equal((await db.query('select published_date from legal_documents where id=$1',[reviewed])).rows[0].published_date,null);
const existing=await document({published:'2001-01-01',amendment:'2020-01-01'});
assert.deepEqual((await complete(existing)).completed_fields,[]);
assert.equal((await complete(existing)).values.published_date,'2001-01-01');
const afterArticle=await document({text:'Artículo 1.- Una cita.\n'+reform});
await assert.rejects(complete(afterArticle,{last_amendment:evidence.last_amendment}),/Literal header/);
await db.query("insert into legal_document_quality values($1,array['published_date','effective_date','last_amendment'],'[{\"code\":\"missing_legal_dates\"},{\"code\":\"low_text\"}]')",[id]);
const completed=await complete(id);
assert.equal(completed.completed_fields.length,2);assert.equal(completed.legal_change_verified,false);
const audit=(await db.query('select * from legal_metadata_evidence where document_id=$1',[id])).rows;
assert.equal(audit.length,2);assert.ok(audit.every(row=>row.source_url===url&&row.content_hash===hash&&text.includes(row.quote)));
const saved=(await db.query('select * from legal_documents where id=$1',[id])).rows[0];
assert.equal(saved.full_text,text);assert.equal(saved.review_status,'no_revisado');
assert.deepEqual((await complete(id)).completed_fields,[]);
assert.equal(Number((await db.query('select count(*) n from legal_metadata_evidence where document_id=$1',[id])).rows[0].n),2);
const quality=(await db.query('select * from legal_document_quality where id=$1',[id])).rows[0];
assert.deepEqual(quality.missing_metadata,['effective_date']);assert.ok(quality.issues.some(issue=>issue.code==='low_text'));
const atomic=await document();
await assert.rejects(complete(atomic,{...evidence,published_date:{...evidence.published_date,value_date:'2001-04-01'}}),/differs from/);
const rolledBack=(await db.query('select * from legal_documents where id=$1',[atomic])).rows[0];
assert.equal(rolledBack.published_date,null);assert.equal(rolledBack.last_amendment,null);
for(const role of ['anon','authenticated']) {
 await db.exec('set role '+role);
 await assert.rejects(db.query('select * from legal_metadata_evidence'),/permission denied/);
 await assert.rejects(complete(id),/permission denied/);await db.exec('reset role');
}
console.log(JSON.stringify({passed:true,environment:'isolated in-memory PostgreSQL',production_mutations:0,checks:20}));await db.close();
