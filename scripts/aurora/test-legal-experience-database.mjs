import assert from 'node:assert/strict';
import {createLegalTestDb} from './legal-test-database.mjs';
const db=await createLegalTestDb();
const workspaceA='90000000-0000-4000-8000-000000000001',workspaceB='90000000-0000-4000-8000-000000000002';
const accountA='80000000-0000-4000-8000-000000000001',accountB='80000000-0000-4000-8000-000000000002';
const first='10000000-0000-4000-8000-000000000001',second='10000000-0000-4000-8000-000000000002',third='10000000-0000-4000-8000-000000000003';
const url='https://www.diputados.gob.mx/synthetic.pdf';
await db.query('insert into aurora_workspaces values($1,$2),($3,$4)',[workspaceA,'Synthetic A',workspaceB,'Synthetic B']);
await db.query('insert into aurora_accounts(id,workspace_id,name) values($1,$2,$3),($4,$5,$6)',[accountA,workspaceA,'Synthetic A',accountB,workspaceB,'Synthetic B']);
await db.query(`insert into legal_sources(id,source_url,fetched_at,content_hash,jurisdiction,name,type,url,status)
 values($1,$2,now(),$3,'MX-MIC','Synthetic legal source','manual',$2,'archived')`,[first,url,'a'.repeat(64)]);
const longStart='Introducción técnica sintética. '.repeat(100);
const body=longStart+'ENCABEZADOREPETIDO\ninicio CABECERA fin.\nLas vacaciones y la participación de los trabajadores en las utilidades requieren seguimiento.';
for(const [id,hash,published,fetched,title,jurisdiction] of [[first,'a','2025-01-01','2026-01-01','Ley Federal del Trabajo – sintético','MX-MIC'],[second,'b','2026-01-01','2026-02-01','Ley Federal del Trabajo – sintético','MX-MIC'],[third,'c',null,'2026-03-01','Manual de prueba','MX-JAL']]){
 await db.query(`insert into legal_documents(id,source_id,source_url,fetched_at,content_hash,jurisdiction,title,version,published_date,storage_path,full_text,media_type,review_status)
 values($1,$2,$3,$4,$5,$6,$7,'synthetic',$8,$9,$10,'application/pdf','revisado_abogado')`,[id,first,id===third?'https://www.imss.gob.mx/synthetic.pdf':url,fetched,hash.repeat(64),jurisdiction,title,published,'legal-raw/originals/'+hash.repeat(2)+'/'+hash.repeat(64)+'.pdf',body]);
 await db.query(`insert into legal_articles(id,source_url,fetched_at,content_hash,jurisdiction,document_id,article_number,title,text,section,char_start,char_end)
 values($1,$2,now(),$3,$4,$1,'1','Artículo 1',$5,'principal',0,$6)`,[id,url,hash.repeat(64),jurisdiction,body,body.length]);
 await db.query('insert into legal_document_quality(id,source_content_hash,search_text,pages_count,analyzer_version) values($1,$2,$3,1,1)',[id,hash.repeat(64),body.replace('ENCABEZADOREPETIDO\n','').replace(' CABECERA ',' ')]);
}
const search=async(q,more={})=>(await db.query('select * from aurora_legal_search_v2($1,$2,$3,$4,$5,$6,$7)',[q,more.take||36,more.skip||0,more.jurisdictions||null,more.institution||null,more.type||null,more.sort||'relevance'])).rows;
assert.equal((await db.query('select family_count from legal_document_catalog where id=$1',[first])).rows[0].family_count,2);
assert.ok((await search('LFT vacaciones')).some(x=>x.document_id===first));
assert.ok((await search('PTU')).some(x=>x.document_id===first));
const filtered=await search('vacaciones',{jurisdictions:['MX-MIC'],institution:'Cámara de Diputados',type:'manual'});
assert.ok(filtered.length>0);assert.ok(filtered.every(x=>x.jurisdiction==='MX-MIC'&&x.institution==='Cámara de Diputados'&&x.document_type==='manual'));
const page1=await search('vacaciones',{take:2}),page2=await search('vacaciones',{take:2,skip:2});
assert.equal(page1.length,2);assert.equal(page2.length,2);assert.equal(page1[0].total,page2[0].total);assert.notEqual(page1[0].record_id+page1[0].kind,page2[0].record_id+page2[0].kind);
assert.equal((await search('vacaciones',{sort:'publication'}))[0].published_date.toISOString().slice(0,10),'2026-01-01');
assert.ok(filtered[0].excerpt.includes('⟦vacaciones⟧'));assert.ok(!filtered[0].excerpt.startsWith('Introducción técnica sintética. Introducción'));
assert.equal((await search('ENCABEZADOREPETIDO')).length,0);
assert.ok((await search('"inicio fin"')).some(x=>x.kind==='documento'));
assert.ok((await search('-ausente')).length>0);
await db.query('insert into aurora_legal_favorites(workspace_id,principal_key,document_id) values($1,$2,$3),($4,$2,$3)',[workspaceA,accountA,first,workspaceB]);
assert.equal(Number((await db.query('select count(*) n from aurora_legal_favorites')).rows[0].n),2);
await assert.rejects(db.query('insert into aurora_legal_favorites(workspace_id,principal_key,document_id) values($1,$2,$3)',[workspaceA,accountA,first]),/duplicate/);
await assert.rejects(db.query('insert into aurora_legal_reviews(workspace_id,document_id,assigned_account_id,updated_by) values($1,$2,$3,$4)',[workspaceA,first,accountB,accountA]),/foreign key/);
await db.query('insert into aurora_legal_reviews(workspace_id,document_id,assigned_account_id,responsible,status,updated_by) values($1,$2,$3,$4,$5,$6)',[workspaceA,first,accountA,'Synthetic A','en_revision',accountA]);
assert.equal((await db.query('select review_status from legal_documents where id=$1',[first])).rows[0].review_status,'revisado_abogado');
await db.query(`insert into legal_refresh_sources(id,source_url,title,kind,last_original_archived_at,last_original_hash,last_original_storage_path)
 values($1,$2,'Synthetic pending OCR','document',now(),$3,$4)`,[first,url,'d'.repeat(64),'legal-raw/originals/dd/'+ 'd'.repeat(64)+'.pdf']);
const source=(await db.query('select pending_extraction,pending_quality,overdue,last_archived_at from legal_refresh_source_status where id=$1',[first])).rows[0];
assert.equal(source.pending_quality,false);assert.equal(source.pending_extraction,true);assert.equal(source.overdue,true);assert.equal(source.last_archived_at,null);
// A diagnosed original with quality warnings already has text; it is not waiting for extraction.
await db.query('update legal_refresh_sources set last_document_id=$1,last_hash=$2,last_original_hash=$2,last_original_storage_path=$3 where id=$1',[first,'a'.repeat(64),'legal-raw/originals/aa/'+ 'a'.repeat(64)+'.pdf']);
await db.query('update legal_document_quality set flagged_pages=ARRAY[1] where id=$1',[first]);
const sourceFlags=async()=>(await db.query('select pending_extraction,pending_quality from legal_refresh_source_status where id=$1',[first])).rows[0];
assert.deepEqual(await sourceFlags(),{pending_extraction:false,pending_quality:true});
await db.query('update legal_document_quality set flagged_pages=ARRAY[]::integer[] where id=$1',[first]);
assert.deepEqual(await sourceFlags(),{pending_extraction:false,pending_quality:false});
await db.query('update legal_refresh_sources set last_original_hash=$2 where id=$1',[first,'e'.repeat(64)]);
assert.deepEqual(await sourceFlags(),{pending_extraction:true,pending_quality:false});
await db.query('delete from legal_document_quality where id=$1',[first]);
assert.deepEqual(await sourceFlags(),{pending_extraction:true,pending_quality:true});
await db.query("insert into legal_refresh_runs(id,run_key,trigger) values($1,'synthetic-daily','manual')",[first]);
await db.query("insert into legal_refresh_events(run_id,source_id,source_url,outcome,details) values($1,$1,$2,'retry',$3)",[first,url,{original_verified:true,error_code:'original_archived_ocr_pending'}]);
const daily=(await db.query('select * from aurora_legal_daily_summary()')).rows[0];
assert.equal(Number(daily.incorporated),0);assert.equal(Number(daily.originals_saved),1);assert.equal(Number(daily.retries),1);
await db.exec('set role anon');
for(const table of ['aurora_legal_favorites','aurora_legal_reviews','legal_document_catalog','legal_refresh_source_status'])await assert.rejects(db.query('select * from '+table),/permission denied/);
await assert.rejects(db.query("select * from aurora_legal_search_v2('vacaciones')"),/permission denied/);
await db.exec('reset role');
console.log(JSON.stringify({status:'passed',environment:'isolated PostgreSQL with actual migrations',production_mutations:0,checks:['same-source versions','acronyms with AND','PTU variants','combined filters','pagination','sort','matching excerpt','derived header cleanup','phrase-safe prefilter','negation','private preferences','deduplication','cross-company assignee rejection','legal review preserved','pending OCR originals','daily extraction vs saved-original counts','anonymous denial']}));
await db.close();
