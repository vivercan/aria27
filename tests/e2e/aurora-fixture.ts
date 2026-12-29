import type {Page,Route} from "@playwright/test";
import {createHash,randomUUID} from "node:crypto";
import {PDFDocument,StandardFonts} from "pdf-lib";
import {emptyWorkspace} from "../../src/lib/aurora/workspace";
import {jurisdictions} from "../../src/lib/aurora/jurisdictions";

export const fixtureCredentials={username:"qa50_fixture",password:"fixture-local-only"};
export const fixtureIds={workspace:"90000000-0000-4000-8000-000000000051",account:"80000000-0000-4000-8000-000000000051",document:"10000000-0000-4000-8000-000000000051",vacancy:"20000000-0000-4000-8000-000000000051"};
export type AuroraFixtureOptions={dropFirstCandidateSaveResponse?:boolean;failFirstDraftClear?:boolean;dropFirstDraftClearResponse?:boolean};
type Row=Record<string,unknown>;
const now=()=>new Date().toISOString();
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export async function installAuroraFixture(page:Page,baseUrl:string,options:AuroraFixtureOptions={}){
 const base=new URL(baseUrl);if(!["127.0.0.1","localhost","[::1]"].includes(base.hostname)||base.protocol!=="http:")throw new Error("Fixture is restricted to local HTTP loopback; never intercept a deployed service.");
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);
 for(let i=1;i<=2;i++){const sheet=pdf.addPage([595,842]);sheet.drawText(`AURORA SYNTHETIC FIXTURE - PAGE ${i}`,{x:40,y:790,size:15,font});sheet.drawText("Synthetic content for interface verification only.",{x:40,y:750,size:11,font});}
 const pdfBytes=Buffer.from(await pdf.save()),hash=createHash("sha256").update(pdfBytes).digest("hex");
 let authenticated=false;
 const unexpected:string[]=[],favorites=new Set<string>(),drafts=new Map<string,Row>();
 const faults={candidateSaveResponsesDropped:0,draftClearsRejected:0,draftClearResponsesDropped:0};
 const originalBytes=new Map<string,Buffer>();
 const document={id:fixtureIds.document,title:"Manual sintético de Recursos Humanos",jurisdiction:"MX",institution:"Institución sintética",document_type:"manual",family_count:1,source_url:"https://example.gob.mx/synthetic.pdf",fetched_at:now(),published_date:"2026-01-01",content_hash:hash,last_amendment:null,effective_date:null,review_status:"no_revisado",notes:"SYNTHETIC FIXTURE. No es un documento jurídico ni un registro de producción.",media_type:"application/pdf",ocr:false};
 const tables:Record<string,Row[]>={
  vacancies:[{id:fixtureIds.vacancy,title:"Vacante sintética QA",department:"Pruebas",location:"Entorno simulado",description:"Fixture",requirements:"Fixture",status:"abierta",document_checklist:["CV"],created_at:now(),updated_at:now()}],
  candidates:[],evaluations:[],people:[],cases:[],time_entries:[],documents:[],agenda:[],reviews:[],
 };
 const settings={...emptyWorkspace(),company_name:"QA AURORA 50",legal_name:"QA AURORA 50",departments:["Pruebas"],locations:["Entorno simulado"]};
 const reply=(route:Route,value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"Cache-Control":"private, no-store","X-Aurora-E2E":"fixture-local-only"},body:JSON.stringify(value)});
 const binary=(route:Route)=>route.fulfill({status:200,contentType:"application/pdf",headers:{"Cache-Control":"private, no-store","X-Content-SHA256":hash},body:pdfBytes});
 await page.route("**/api/**",async route=>{
  const req=route.request(),url=new URL(req.url()),method=req.method(),path=url.pathname.replace(/^\/api\/aurora\/?/,"");
  if(url.origin!==base.origin){unexpected.push(`${method} foreign API origin`);return route.abort("blockedbyclient");}
  const body=()=>req.postDataJSON() as Row;
  if(path==="session")return reply(route,authenticated?{user:{name:"QA sintético",email:fixtureCredentials.username,role:"aurora",individual:false},ai:false}:{error:"Inicia sesión en Aurora"},authenticated?200:401);
  if(path==="auth"){
   if(method==="DELETE"){authenticated=false;return reply(route,{ok:true});}
   const value=body();authenticated=value.username===fixtureCredentials.username&&value.password===fixtureCredentials.password;
   return reply(route,authenticated?{ok:true}:{error:"Acceso inválido"},authenticated?200:401);
  }
  if(!authenticated)return reply(route,{error:"Inicia sesión en Aurora"},401);
  if(path==="settings"&&method==="GET")return reply(route,{settings,updated_at:"2026-01-01T00:00:00.000Z"});
  if(path==="accounts"&&method==="GET")return reply(route,{items:[{id:fixtureIds.account,username:fixtureCredentials.username,name:"QA sintético",role:"admin",active:true}],workspaces:[{id:fixtureIds.workspace,name:"QA AURORA 50"}],workspace_id:fixtureIds.workspace,platform_owner:false});
  if(path==="health")return reply(route,{checked_at:now(),app:{status:"ok",version:"SYNTHETIC-FIXTURE"},library:{status:"pending",documents:1,sources:1,last_refresh:null,scheduled_observed:false},backup:{status:"pending",last_completed:null,verified_items:0,expected_items:0,tables:0,files:0,restore_verified_at:null,scope:"Fixture de UI: no acredita respaldo ni restauración real."}});
  if(path==="operations"){
   if(method==="POST"){
    const input=body(),values=input.values as Row,id=String(input.id);const table=input.action==="agenda"?"agenda":input.action==="candidate"?"candidates":"vacancies";
    const previous=tables[table].find(r=>r.id===id);if(previous&&previous.updated_at!==input.updated_at)return reply(route,{error:"El registro cambió"},409);
    const stage=table==="candidates"?{stage_entered_at:previous&&previous.stage===values.stage?previous.stage_entered_at:now()}:{};
    const row={...previous,...values,...stage,id,created_at:previous?.created_at||now(),updated_at:now()};tables[table]=[row,...tables[table].filter(r=>r.id!==id)];return reply(route,{item:row},previous?200:201);
   }
   const mode=url.searchParams.get("mode");if(mode==="lookups")return reply(route,{accounts:[{id:fixtureIds.account,name:"QA sintético",role:"admin"}],vacancies:tables.vacancies,truncated:false});
   if(mode==="agenda")return reply(route,{items:tables.agenda,total:tables.agenda.length,next:null});
   // This fixture models only synthetic candidate follow-up. Real date/isolation
   // semantics are exercised separately against the actual PostgreSQL function.
   const day=today(),end=new Date(day+"T12:00:00Z");end.setUTCDate(end.getUTCDate()+7);const until=end.toISOString().slice(0,10);
   const items=tables.candidates.filter(row=>row.follow_up_on&&String(row.follow_up_on)<=until&&!["archivado","contratado"].includes(String(row.stage))).map(row=>({id:"candidate:"+row.id,kind:"candidate",record_id:row.id,title:row.full_name,date:row.follow_up_on,overdue:String(row.follow_up_on)<day})).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
   return reply(route,{today:day,until,items,total:items.length,truncated:false});
  }
  if(path==="drafts"){
   if(method==="GET")return reply(route,{item:drafts.get(`${url.searchParams.get("resource")}:${url.searchParams.get("record_id")||"new"}`)||null});
   const input=body(),key=`${input.resource}:${input.record_id||"new"}`,old=drafts.get(key);if(Number(input.revision)!==Number(old?.revision||0))return reply(route,{error:"El borrador cambió"},409);
   if(input.action==="clear"&&options.failFirstDraftClear&&!faults.draftClearsRejected){
    faults.draftClearsRejected++;return route.abort("connectionreset");
   }
   const item={...input,id:old?.id||randomUUID(),revision:Number(input.revision)+1,saved_at:now(),cleared_at:input.action==="clear"?now():null};drafts.set(key,item);
   if(input.action==="clear"&&options.dropFirstDraftClearResponse&&!faults.draftClearResponsesDropped){
    faults.draftClearResponsesDropped++;return route.abort("connectionreset");
   }
   return reply(route,{item});
  }
  if(path==="duplicates")return reply(route,{items:[],total:0});
  if(path==="history")return reply(route,{items:[]});
  if(path==="sourcing"&&method==="GET")return reply(route,{items:[],total:0});
  if(["connections","chat","passkeys"].includes(path)&&method==="GET")return reply(route,{items:[]});
  if(path==="faceid"&&method==="GET")return reply(route,{settings:{configured:false,enabled:false,verified_at:null},employees:[]});
  if(path==="recovery"&&method==="GET")return reply(route,{configured:false,contact:null});
  if(path==="attendance"&&method==="GET")return reply(route,{settings:{aria_base_url:"https://example.test",enabled:false,auto_sync:false,has_api_key:false,last_success_at:null,last_error_code:null,next_retry_at:null},employees:[],people:[],links:[],runs:[],issues:[],pending_total:0,readers:[]});
  if(path==="knowledge")return reply(route,{entries:[],states:Object.entries(jurisdictions).filter(([k])=>k!=="MX").map(([,name])=>({name,legislation:"https://example.gob.mx",gazette:"https://example.gob.mx"})),news:[],checked_at:now(),snapshot_on:today(),news_reviewed_on:today(),live:{laws:false,rules:false,states:false,news:false}});
  if(path==="templates"&&method==="GET")return reply(route,{items:[{id:"30000000-0000-4000-8000-000000000051",name:"Formato sintético de prueba",jurisdiction:"MX",category:"personalizado",body:"DOCUMENTO SINTÉTICO PARA PRUEBAS. No requiere datos personales.",notes:"SYNTHETIC FIXTURE",source_url:"",review_status:"borrador",reviewed_by:"",reviewed_on:null,active:true,base_key:"",updated_at:"2026-01-01T00:00:00.000Z"}],included:[],official:[],next:null});
  if(path==="templates/export"&&method==="POST")return binary(route);
  if(path==="legal/download")return binary(route);
  if(path==="legal/favorites"){
   if(method==="POST"){const input=body();if(input.favorite)favorites.add(String(input.document_id));else favorites.delete(String(input.document_id));return reply(route,{ok:true,favorite:input.favorite});}
   return reply(route,{items:favorites.has(document.id)?[document]:[],total:favorites.size,next:null});
  }
  if(path==="legal/bundle"&&method==="POST")return reply(route,{items:[{...document,filename:"Manual_sintetico.pdf",download_url:"/api/aurora/legal/download?kind=document&id="+document.id}],max_file_bytes:52*1024*1024,max_total_bytes:100*1024*1024});
  if(path==="legal/workbench"){
   const mode=url.searchParams.get("mode");if(mode==="bootstrap")return reply(route,{institutions:[document.institution],types:["manual"],favorites:[...favorites],can_review:true,documents:1,ocr:0});
   if(mode==="overview")return reply(route,{runs:[],sources:[],events:[],daily:[],total:0,next:null});
   if(mode==="coverage")return reply(route,{items:Object.entries(jurisdictions).filter(([k])=>k!=="MX").map(([code,name])=>({code,name,documents:0,ocr:0,registered_sources:0}))});
   if(mode==="reviews")return reply(route,{items:tables.reviews,accounts:[{id:fixtureIds.account,name:"QA sintético"}],can_review:true,total:0,next:null});
   const quality={source_content_hash:hash,pages_count:2,flagged_pages:[],missing_metadata:["effective_date"],issues:[],checked_at:now(),analyzer_version:1};
   if(mode==="quality")return reply(route,{document,quality});
   if(mode==="versions")return reply(route,{document,items:[document],total:1,next:null});
   if(mode==="pages"){const selected=Number(url.searchParams.get("page"));const items=[1,2].filter(n=>!selected||n===selected).map(n=>({id:randomUUID(),page_number:n,text:`CAPÍTULO ${n}\nTexto sintético de RH.`,headings:[`CAPÍTULO ${n}`],truncated:false,ocr_applied:false,characters:40,issues:[]}));return reply(route,{document,quality,items,total:items.length,next:null});}
  }
  if(path==="legal"){
   const mode=url.searchParams.get("mode")||"documents";if(mode==="document")return reply(route,{document,items:[],total:0,next:null});
   if(mode==="search")return reply(route,{items:[{kind:"documento",record_id:document.id,title:document.title,source_url:document.source_url,excerpt:"Manual de ⟦Recursos Humanos⟧ sintético.",total:1}],total:1,next:null});
   if(mode==="rules")return reply(route,{salary:[],overtime:[],termination:[]});
   if(["noms","authorities"].includes(mode))return reply(route,{items:[],total:0,next:null});
   const match=(!url.searchParams.get("institution")||url.searchParams.get("institution")===document.institution)&&(!url.searchParams.get("document_type")||url.searchParams.get("document_type")==="manual")&&(!url.searchParams.get("jurisdiction")||url.searchParams.get("jurisdiction")==="MX");
   return reply(route,{items:match?[document]:[],total:match?1:0,next:null});
  }
  // Local byte readback for a URL issued by the authenticated document endpoint.
  // It uses the uploaded multipart bytes; this is not a Supabase ACL/storage mock.
  if(path.startsWith("fixture-originals/")&&method==="GET"){
   const id=path.slice("fixture-originals/".length),row=tables.documents.find(item=>item.id===id),bytes=originalBytes.get(id);
   if(!row||!bytes)return reply(route,{error:"Fixture: original no encontrado"},404);
   return route.fulfill({status:200,contentType:String(row.mime_type),headers:{"Cache-Control":"private, no-store","X-Aurora-E2E":"fixture-local-only"},body:bytes});
  }
  if(path==="documents"&&method==="GET"&&url.searchParams.has("id")){
   const id=url.searchParams.get("id")!,row=tables.documents.find(item=>item.id===id);
   if(!row)return reply(route,{error:"No encontrado"},404);
   return reply(route,url.searchParams.get("metadata")==="1"?{item:row}:{url:new URL("/api/aurora/fixture-originals/"+id,base).href});
  }
  if(path==="documents"&&method==="POST"){
   // Browser FormData is intentionally kept intact. This local fixture covers
   // synthetic TXT CVs and readback only; it does not emulate server ACLs.
   const raw=req.postDataBuffer(),contentType=req.headers()["content-type"]||"";
   if(!raw||!contentType.startsWith("multipart/form-data;"))return reply(route,{error:"Fixture: se requiere multipart"},400);
   const form=await new Response(new Uint8Array(raw).buffer,{headers:{"content-type":contentType}}).formData().catch(()=>null);
   const file=form?.get("file"),candidateId=String(form?.get("candidate_id")||"");
   if(!file||typeof file==="string"||file.type!=="text/plain"||!file.size||file.size>4*1024*1024)return reply(route,{error:"Fixture: CV TXT sintético inválido"},400);
   if(!tables.candidates.some(item=>item.id===candidateId))return reply(route,{error:"Fixture: candidato no encontrado"},404);
   const bytes=Buffer.from(await file.arrayBuffer()),sha=createHash("sha256").update(bytes).digest("hex");
   const id=req.headers()["x-aurora-request-id"]||randomUUID(),previous=tables.documents.find(item=>item.id===id),category=String(form?.get("category")||"documento");
   if(previous)return reply(route,previous.content_sha256===sha&&previous.candidate_id===candidateId&&previous.category===category?{item:{id:previous.id,name:previous.name,created_at:previous.created_at}}:{error:"Fixture: referencia distinta"},previous.content_sha256===sha&&previous.candidate_id===candidateId&&previous.category===category?200:409);
   const row={id,name:file.name,mime_type:file.type,size_bytes:bytes.length,content_sha256:sha,category,candidate_id:candidateId,person_id:null,evaluation_id:null,expires_on:null,supersedes_id:null,workspace_id:fixtureIds.workspace,created_by:fixtureCredentials.username,created_at:now(),updated_at:now()};
   originalBytes.set(id,bytes);tables.documents.unshift(row);
   // Match the production receipt: persisted metadata is available only by GET.
   return reply(route,{item:{id:row.id,name:row.name,created_at:row.created_at}},201);
  }
  const [resource,id]=path.split("/");if(["candidates","vacancies","evaluations","people","cases","time_entries","documents"].includes(resource)){
   if(method==="GET"){
    const selected=url.searchParams.get("id");if(selected){const item=tables[resource].find(r=>r.id===selected);return reply(route,item?{item}:{error:"No encontrado"},item?200:404);}
    const q=(url.searchParams.get("q")||"").toLowerCase(),stage=url.searchParams.get("stage");let items=tables[resource].filter(r=>(!q||JSON.stringify(r).toLowerCase().includes(q))&&(!stage||r.stage===stage));const total=items.length,offset=Number(url.searchParams.get("offset")||0);items=items.slice(offset,offset+100);return reply(route,{items,total,next:offset+100<total?offset+100:null});
   }
   if(method==="POST"||method==="PATCH"){
    const input=body(),values=method==="PATCH"?input.values as Row:input,recordId=id||req.headers()["x-aurora-request-id"]||randomUUID(),previous=tables[resource].find(r=>r.id===recordId);
    if(method==="PATCH"&&previous?.updated_at!==input.updated_at)return reply(route,{error:"El registro cambió"},409);
    const stage=resource==="candidates"?{stage_entered_at:previous&&previous.stage===values.stage?previous.stage_entered_at:now()}:{};
    const row={...previous,...values,...stage,id:recordId,created_at:previous?.created_at||now(),updated_at:now()};tables[resource]=[row,...tables[resource].filter(r=>r.id!==recordId)];
    if(options.dropFirstCandidateSaveResponse&&resource==="candidates"&&method==="POST"&&!faults.candidateSaveResponsesDropped){
     // The synthetic server has committed the row; only the response is lost.
     // This route is installed exclusively on explicit local HTTP loopback fixtures.
     faults.candidateSaveResponsesDropped++;return route.abort("connectionreset");
    }
    return reply(route,{item:row},method==="POST"?201:200);
   }
  }
  unexpected.push(`${method} ${url.pathname}`);return reply(route,{error:"Ruta no cubierta por el fixture local"},501);
 });
 return {unexpected,document,pdfBytes,faults};
}
