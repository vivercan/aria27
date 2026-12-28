/** Read-only remote access; restoration writes ONLY to a new local directory. */
import { PGlite } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import assert from 'node:assert/strict';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const ident=value=>{assert.match(value,/^[a-z_][a-z0-9_]*$/);return '"'+value+'"';};
const type=value=>{assert.match(value,/^(?:uuid|text|jsonb?|boolean|smallint|integer|bigint|real|double precision|numeric(?:\(\d+,\d+\))?|timestamp(?:\(\d+\))? (?:with|without) time zone|date|time (?:with|without) time zone|bytea|tsvector|character varying(?:\(\d+\))?)(?:\[\])?$/);return value;};
export async function restoreLogicalCut(manifest,readCopy,out) {
 assert.equal(manifest.format,'aurora-backup-v1');assert.equal(manifest.status,'complete');assert.equal(manifest.coverage_errors||0,0);
 assert.equal(manifest.entries.length,manifest.item_count);
 await mkdir(out,{mode:0o700});
 await mkdir(join(out,'files'),{mode:0o700});
 const payloads=new Map(),rawPayloads=new Map();let fileBytes=0;
 for(const entry of manifest.entries){
  assert.equal(entry.status,'verified');assert.match(entry.sha256,/^[a-f0-9]{64}$/);
  const data=await readCopy(entry);assert.equal(data.byteLength,entry.size_bytes);assert.equal(hash(data),entry.sha256);
  if(entry.kind==='file'){await writeFile(join(out,'files',`${entry.id}.bin`),data,{mode:0o600});fileBytes+=data.byteLength;}
  else {const raw=new TextDecoder().decode(data);payloads.set(entry.id,JSON.parse(raw));rawPayloads.set(entry.id,raw);}
 }
 const schemaEntry=manifest.entries.find(x=>x.kind==='schema');assert.ok(schemaEntry);
 const schema=payloads.get(schemaEntry.id);assert.equal(schema.format,'aurora-logical-schema-v1');
 const fileEntries=new Map(manifest.entries.filter(x=>x.kind==='file').map(x=>[x.source_bucket+'/'+x.source_path,x]));
 for(const ref of schema.required_files||[]){const item=fileEntries.get(ref.bucket+'/'+ref.path);assert.ok(item,'referenced original missing');if(ref.sha256)assert.equal(item.sha256,ref.sha256);}
 const db=new PGlite(join(out,'postgres'));
 const counts={};let relationalChecks=0;const externalDependencies=[];
 try{
  for(const table of schema.tables){
   const cols=table.columns.map(c=>`${ident(c.name)} ${type(c.type)}${c.not_null?' not null':''}`);
   await db.exec(`create table ${ident(table.table)} (${cols.join(',')})`);
   counts[table.table]=0;
  }
  for(const entry of manifest.entries.filter(x=>x.kind==='table')){
   const payload=payloads.get(entry.id);const table=schema.tables.find(t=>t.table===payload.table);assert.ok(table);
   if(payload.rows.length){
    await db.query(`insert into ${ident(table.table)} select * from jsonb_populate_recordset(null::${ident(table.table)},$1::jsonb->'rows')`,[rawPayloads.get(entry.id)]);
    counts[table.table]+=payload.rows.length;
   }
  }
  for(const table of schema.tables){
   for(const c of table.constraints||[]){
    if(['p','u'].includes(c.type)){await db.exec(`alter table ${ident(table.table)} add constraint ${ident(c.name)} ${c.type==='p'?'primary key':'unique'} (${c.columns.map(ident).join(',')})`);relationalChecks++;}
   }
  }
  for(const table of schema.tables){
   for(const c of table.constraints||[]){
    if(c.type!=='f')continue;
    const target=c.reference_table.replace(/^public\./,'');
    if(!schema.tables.some(t=>t.table===target)){externalDependencies.push({table:table.table,reference:c.reference_table});continue;}
    await db.exec(`alter table ${ident(table.table)} add constraint ${ident(c.name)} foreign key (${c.columns.map(ident).join(',')}) references ${ident(target)} (${c.reference_columns.map(ident).join(',')})`);relationalChecks++;
   }
   const readback=await db.query(`select count(*)::integer n from ${ident(table.table)}`);assert.equal(readback.rows[0].n,counts[table.table]);
  }
 }finally{await db.close();}
 const report={run_id:manifest.run_id,restored_at:new Date().toISOString(),environment:'isolated local PostgreSQL (PGlite)',scope:'Logical restoration of Aurora rows, original bytes and internal primary/unique/foreign keys. Generated columns restored as stored values. Application functions, triggers, RLS policies and Supabase platform services are not disaster-recovery tested here.',tables:Object.keys(counts).length,rows:Object.values(counts).reduce((a,b)=>a+b,0),files:fileEntries.size,file_bytes:fileBytes,sha256_verified:manifest.entries.length,required_originals_verified:(schema.required_files||[]).length,relational_checks:relationalChecks,external_dependencies:externalDependencies,production_writes:0,counts};
 await writeFile(join(out,'RESTORE_RESULT.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});return report;
}
if(process.argv[1]&&resolve(process.argv[1])===new URL(import.meta.url).pathname){
 process.umask(0o077);
 const args=Object.fromEntries(process.argv.slice(2).reduce((out,value,index,array)=>index%2?out:[...out,[value,array[index+1]]],[]));
 try{
  assert.ok(args['--connection-file']&&args['--run-id']&&args['--out']);
  assert.match(args['--run-id'],/^[a-f0-9-]{36}$/i);
  const connection=JSON.parse(await readFile(args['--connection-file'],'utf8'));
  const url=new URL(connection.url);assert.equal(url.protocol,'https:');assert.ok(url.hostname.endsWith('.supabase.co'));
  const client=createClient(connection.url,connection.key,{auth:{persistSession:false,autoRefreshToken:false}});
  const run=await client.from('aurora_backup_runs').select('manifest_path,manifest_sha256,status').eq('id',args['--run-id']).single();assert.equal(run.error,null);assert.equal(run.data.status,'complete');
  const read=async path=>{assert.ok(path.startsWith(`aurora-v1/${args['--run-id']}/`));const result=await client.storage.from('backups').download(path);assert.equal(result.error,null);return new Uint8Array(await result.data.arrayBuffer());};
  const raw=await read(run.data.manifest_path);assert.equal(hash(raw),run.data.manifest_sha256);
  const report=await restoreLogicalCut(JSON.parse(new TextDecoder().decode(raw)),e=>read(e.backup_path),resolve(args['--out']));
  console.log(JSON.stringify(report));
 }catch{console.error('Restoration failed; no production data was modified. Inspect the private local directory and retry into a new directory.');process.exitCode=1;}
}
