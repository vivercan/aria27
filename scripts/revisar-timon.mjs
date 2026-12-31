// Metadata only. No model weights or repository code are downloaded or executed.
import fs from 'node:fs';
const items=JSON.parse(fs.readFileSync('public/comunicacion-jj/proyectos.json','utf8'));
const projectKeys=[...new Set(items.map(x=>x.repo))];
async function json(url){
 const headers={'User-Agent':'Timon-Face-catalog'};
 if(new URL(url).hostname==='api.github.com' && process.env.GITHUB_TOKEN) headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
 const r=await fetch(url,{headers,signal:AbortSignal.timeout(15000),redirect:'follow'});
 if(!r.ok)throw Error('HTTP '+r.status);
 return r.json()
}
async function check(repo){
 if(!/^(hf:)?[\w.-]+\/[\w.-]+$/.test(repo))throw Error('invalid identifier');
 if(repo.startsWith('hf:')){
  const m=await json('https://huggingface.co/api/models/'+repo.slice(3));
  return [repo,m.id,m.cardData?.license||null,m.downloads,m.lastModified?.slice(0,10),false,m.sha]
 }
 const api='https://api.github.com/repos/'+repo;
 const m=await json(api);
 const c=await json(api+'/commits/'+encodeURIComponent(m.default_branch));
 return [repo,m.full_name,m.license?.spdx_id||null,m.stargazers_count,c.commit.committer.date.slice(0,10),m.archived,c.sha]
}
const results=[];
for(let i=0;i<projectKeys.length;i+=3){
 await Promise.all(projectKeys.slice(i,i+3).map(async key=>{
  let a;
  try{a=await check(key)}catch(e){a=[key,null,e.message]}
  results.push(a);
  console.log('JJDATA '+JSON.stringify(a));
 }));
}
const changes=[];
for(const [key,name,license,count,date,arch,sha] of results){
 const x=items.find(t=>t.repo===key);
 if(!name||name!==(x.canonical||key.replace(/^hf:/,''))||license!==x.license||arch!==Boolean(x.archived)||sha!==x.sha)
 changes.push([key,name,license,count,date,arch,sha]);
}
fs.writeFileSync('revision-timon.json',JSON.stringify({at:new Date(),results,changes},null,2));
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Timón Face · Revisión de fuentes\n'+results.length+' proyectos · '+changes.length+' para revisión editorial. No se publica automáticamente.\n\n'+changes.map(x=>'- '+x.slice(0,6).join(' · ')).join('\n'));
if(process.env.GITHUB_EVENT_NAME==='schedule'&&changes.length)process.exitCode=1;
