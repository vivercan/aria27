import { restoreLogicalCut } from './restore-backup-isolated.mjs';
import { PGlite } from '@electric-sql/pglite';
import { createHash } from 'node:crypto';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const root=await mkdtemp(join(tmpdir(),'aurora-restore-synthetic-'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const file=new TextEncoder().encode('ORIGINAL SYNTHETIC FILE');
const schema={format:'aurora-logical-schema-v1',tables:[{table:'aurora_test',columns:[{name:'id',type:'bigint',not_null:true},{name:'amount',type:'numeric',not_null:true}],constraints:[{type:'p',name:'aurora_test_pkey',columns:['id']}]}],required_files:[{bucket:'legal-raw',path:'synthetic.pdf',sha256:digest(file)}]};
const bytes=[new TextEncoder().encode(JSON.stringify(schema)),new TextEncoder().encode('{"table":"aurora_test","rows":[{"id":9007199254740993,"amount":0.123456789123456789}]}'),file];
const entries=bytes.map((data,index)=>({id:index+1,kind:index===0?'schema':index===1?'table':'file',status:'verified',source_bucket:index===2?'legal-raw':null,source_path:index===2?'synthetic.pdf':null,sha256:digest(data),size_bytes:data.length}));
const manifest={format:'aurora-backup-v1',status:'complete',run_id:'synthetic',item_count:3,entries};
try{
 const report=await restoreLogicalCut(manifest,async e=>bytes[e.id-1],join(root,'valid'));
 assert.equal(report.production_writes,0);assert.equal(report.rows,1);assert.equal(report.files,1);assert.equal(report.required_originals_verified,1);
 const db=new PGlite(join(root,'valid','postgres'));
 const rows=await db.query('select id::text,amount::text from aurora_test');
 assert.equal(rows.rows[0].id,'9007199254740993');assert.equal(rows.rows[0].amount,'0.123456789123456789');await db.close();
 await assert.rejects(restoreLogicalCut(manifest,async e=>e.id===3?new Uint8Array([1]):bytes[e.id-1],join(root,'corrupt')));
 console.log(JSON.stringify({passed:7,environment:'isolated PostgreSQL restoration',checks:['rows','originals','reference','bigint precision','numeric precision','hash rejection','zero production writes']}));
}finally{await rm(root,{recursive:true,force:true});}
