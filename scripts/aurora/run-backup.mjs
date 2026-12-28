/** Controlled operator invocation of the same resumable worker deployed in Vercel. */
import { readFile,writeFile } from 'node:fs/promises';
import { createBackupClient,runAuroraBackup } from '../../src/lib/aurora/backup.ts';
const args=Object.fromEntries(process.argv.slice(2).reduce((out,value,index,array)=>index%2?out:[...out,[value,array[index+1]]],[]));
if(!args['--connection-file']||!args['--report'])throw new Error('connection-file and report required');
process.umask(0o077);
const connection=JSON.parse(await readFile(args['--connection-file'],'utf8'));
const report={started_at:new Date().toISOString(),invocation:'operator, same worker as scheduled route',batches:[]};
let complete=false;
for(let batch=0;batch<80;batch++){
 try{
  const result=await runAuroraBackup(createBackupClient(connection.url,connection.key),args['--commit']||'working-tree',30000);
  report.batches.push({...result,checked_at:new Date().toISOString()});
  await writeFile(args['--report'],JSON.stringify(report,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify(result));
  if(['complete','partial'].includes(result.status)){complete=result.status==='complete';break;}
  if(result.status==='busy'||!result.processed)await new Promise(resolve=>setTimeout(resolve,30000));
 }catch(error){
  const code=error instanceof Error&&/^[a-z_]+$/.test(error.message)?error.message:'bounded_invocation_stopped';
  report.batches.push({status:'interrupted',code,checked_at:new Date().toISOString()});
  await writeFile(args['--report'],JSON.stringify(report,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify({status:'interrupted',code,resume:'durable checkpoints retained'}));
  await new Promise(resolve=>setTimeout(resolve,30000));
 }
}
if(!complete)process.exitCode=1;
