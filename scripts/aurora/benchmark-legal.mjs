import { createLegalTestDb } from './legal-test-database.mjs';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { zipSync,unzipSync,strToU8 } from 'fflate';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=await createLegalTestDb();
const documents=Number(process.argv[2]||5000),articlesPerDocument=10;
assert.ok(Number.isInteger(documents)&&documents>=100&&documents<=20000);
const out=process.argv[3]||'docs/evidence/aurora-50/performance-synthetic.json';
const start=performance.now();
await db.exec(`create temporary table bench_seed as
select g,md5('doc'||g)::uuid id,md5('source'||g)::uuid sid,repeat(md5('doc'||g),2) hash,
 'https://www.diputados.gob.mx/synthetic/'||g||'.pdf' url,
 'Ley Federal del Trabajo · sintético '||g title,
 repeat('ENCABEZADO institucional sintético. Procedimiento de recursos humanos. ',35)||
 case when g%113=0 then ' Las vacaciones, el aguinaldo y la participación de los trabajadores en las utilidades se registran con precisión. ' else ' El registro administrativo conserva la información aportada. ' end body
from generate_series(1,${documents}) g;
insert into legal_sources(id,source_url,fetched_at,content_hash,jurisdiction,name,type,url,status)
select sid,url,now(),hash,case when g%2=0 then 'MX-AGU' else 'MX-JAL' end,title,'manual',url,'archived' from bench_seed;
insert into legal_documents(id,source_id,source_url,fetched_at,content_hash,jurisdiction,title,version,storage_path,full_text,media_type)
select id,sid,url,now(),hash,case when g%2=0 then 'MX-AGU' else 'MX-JAL' end,title,'synthetic','legal-raw/originals/'||left(hash,2)||'/'||hash||'.pdf',body,'application/pdf' from bench_seed;
insert into legal_articles(id,source_url,fetched_at,content_hash,jurisdiction,document_id,article_number,title,text,section,char_start,char_end)
select md5(s.g||'article'||a)::uuid,url,now(),repeat(md5(s.g||'article'||a),2),case when s.g%2=0 then 'MX-AGU' else 'MX-JAL' end,
 s.id,a::text,'Artículo '||a,body,'principal',0,char_length(body) from bench_seed s cross join generate_series(1,${articlesPerDocument}) a;
insert into legal_document_quality(id,source_content_hash,search_text,pages_count,analyzer_version)
select id,hash,replace(body,'ENCABEZADO institucional sintético. ',''),1,1 from bench_seed;
analyze legal_documents;analyze legal_sources;analyze legal_articles;analyze legal_document_quality;`);
const definition=(await db.query("select pg_get_functiondef('aurora_legal_search_v2(text,integer,integer,text[],text,text,text)'::regprocedure) definition")).rows[0].definition;
const needle='where (t.prefilter is null or d.tsv @@ t.prefilter)';assert.ok(definition.includes(needle));
await db.exec(definition.replace('FUNCTION public.aurora_legal_search_v2(','FUNCTION public.aurora_legal_search_no_prefilter_bench(').replace(needle,'where true'));
const cases=['vacaciones','LFT aguinaldo','PTU'];const measurements=[];
const key=row=>row.kind+':'+row.record_id;
for(const query of cases){
 const baseline=await db.query('select * from aurora_legal_search_no_prefilter_bench($1,36)',[query]);
 const optimized=await db.query('select * from aurora_legal_search_v2($1,36)',[query]);
 assert.deepEqual(optimized.rows.map(key),baseline.rows.map(key));assert.equal(optimized.rows[0]?.total,baseline.rows[0]?.total);
 const result={query,returned:optimized.rows.length,total:Number(optimized.rows[0]?.total||0),same_results:true};
 for(const [label,name] of [['without_prefilter','aurora_legal_search_no_prefilter_bench'],['indexed_prefilter','aurora_legal_search_v2']]){
  const values=[];for(let i=0;i<5;i++){const t=performance.now();await db.query(`select * from ${name}($1,36)`,[query]);values.push(performance.now()-t);}
  values.sort((a,b)=>a-b);result[label]={samples_ms:values.map(n=>Math.round(n)),p50_ms:Math.round(values[2]),p95_ms:Math.round(values[4])};
 }
 measurements.push(result);console.log(JSON.stringify(result));
}
const plan=await db.query("explain (analyze,buffers,format json) select id from legal_documents where tsv @@ plainto_tsquery('spanish','aguinaldo')");
const downloads=[];
for(const sizeMiB of [10,32]){
 const bytes=new Uint8Array(sizeMiB*1024*1024);for(let i=0;i<bytes.length;i++)bytes[i]=(i*31)%251;
 const t=performance.now(),sha=createHash('sha256').update(bytes).digest('hex');
 const packed=zipSync({'originales/synthetic.bin':bytes,'INDICE.json':strToU8(JSON.stringify({file:'originales/synthetic.bin',sha256:sha}))},{level:0});
 const unpacked=unzipSync(packed);assert.equal(createHash('sha256').update(unpacked['originales/synthetic.bin']).digest('hex'),sha);
 downloads.push({original_bytes:bytes.length,zip_bytes:packed.length,create_and_verify_ms:Math.round(performance.now()-t),hash_verified:true});
}
await db.close();
const report={checked_at:new Date().toISOString(),environment:'isolated PostgreSQL/PGlite and in-memory ZIP; entirely synthetic data',production_writes:0,documents,articles:documents*articlesPerDocument,query_comparison:'Same v2 query before/after its indexed prefilter; identical selected results asserted. Not production network latency.',measurements,downloads,network_transfer_measured:false,prefilter_plan:plan.rows,elapsed_ms:Math.round(performance.now()-start)};
await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true});await writeFile(out,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({saved:out,documents,articles:report.articles,comparisons:measurements.length,download_sizes:downloads.map(x=>x.original_bytes)}));
