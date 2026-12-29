import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora,json,dbError } from "@/lib/aurora/server";
import { auroraDb } from "@/lib/aurora/scope";
import { workbenchQuery,literalDiff,COMPARE_BLOCK,documentHeadings } from "@/lib/aurora/legal-workbench";
import { DOCUMENT_COLUMNS } from "@/lib/aurora/legal-catalog-server";
import { documentJurisdictionAliases } from "@/lib/aurora/legal-catalog";
import { jurisdictions } from "@/lib/aurora/jurisdictions";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(req:NextRequest){
 const auth=await requireAurora(req);if(!auth.ok)return auth.res;
 const input=workbenchQuery.safeParse(Object.fromEntries(req.nextUrl.searchParams));if(!input.success)return json({error:"Consulta de biblioteca inválida"},400);
 const p=input.data,db=getSupabaseAdmin(),scoped=auroraDb(auth),principal=auth.account_id||"owner";
 if(p.mode==="bootstrap"){
  const [options,favorites]=await Promise.all([db.rpc("aurora_legal_catalog_options"),scoped.from("aurora_legal_favorites").select("document_id",{count:"exact"}).eq("principal_key",principal).order("created_at",{ascending:false}).range(0,499)]);
  if(options.error||favorites.error)return dbError(options.error||favorites.error);
  return json({...(options.data||{}),favorites:(favorites.data||[]).map(x=>x.document_id),favorite_total:favorites.count,can_review:auth.role!=="viewer",principal_name:auth.name});
 }
 if(p.mode==="overview"){
  let sourceQuery=db.from("legal_refresh_source_status").select("id,source_url,title,agency,jurisdiction,kind,enabled,last_checked_at,last_success_at,last_archived_at,last_original_archived_at,last_original_hash,last_hash,last_document_id,status,consecutive_failures,next_attempt_at,error_code,pending_extraction,overdue,pending_quality",{count:"exact"});
  if(p.source_filter==="attention")sourceQuery=sourceQuery.or("status.in.(pending,retry,blocked),overdue.eq.true,pending_extraction.eq.true,pending_quality.eq.true");
  if(p.source_filter==="overdue")sourceQuery=sourceQuery.eq("overdue",true);
  if(p.source_filter==="extraction")sourceQuery=sourceQuery.eq("pending_extraction",true);
  if(p.source_filter==="quality")sourceQuery=sourceQuery.eq("pending_quality",true);
  if(p.source_filter==="retry")sourceQuery=sourceQuery.in("status",["retry","blocked"]);
  const [runs,sources,events,daily]=await Promise.all([
   db.from("legal_refresh_runs").select("id,trigger,status,started_at,finished_at,heartbeat_at,summary,error_code").order("started_at",{ascending:false}).limit(14),
   sourceQuery.order("consecutive_failures",{ascending:false}).order("title").range(p.offset,p.offset+35),
   db.from("legal_refresh_events").select("id,run_id,source_url,outcome,document_id,checked_at,details").order("checked_at",{ascending:false}).limit(30),
   db.rpc("aurora_legal_daily_summary"),
  ]);if(runs.error||sources.error||events.error||daily.error)return dbError(runs.error||sources.error||events.error||daily.error);
  return json({runs:runs.data,sources:sources.data,events:events.data,daily:daily.data,total:sources.count,next:(sources.count||0)>p.offset+36?p.offset+36:null});
 }
 if(p.mode==="coverage"){
  const result=await db.rpc("aurora_legal_coverage");if(result.error)return dbError(result.error);
  const rows=result.data as {jurisdiction:string;documents:number;ocr:number;registered_sources:number}[];
  return json({items:Object.entries(jurisdictions).filter(([k])=>k!=="MX").map(([code,name])=>{
   const aliases=documentJurisdictionAliases("MX-"+code),matches=rows.filter(x=>aliases.includes(x.jurisdiction));
   return {code,name,documents:matches.reduce((sum,x)=>sum+Number(x.documents),0),ocr:matches.reduce((sum,x)=>sum+Number(x.ocr),0),registered_sources:matches.reduce((sum,x)=>sum+Number(x.registered_sources),0)};
  }),note:"El número de originales indica presencia documental; no acredita cobertura total ni vigencia jurídica."});
 }
 if(p.mode==="reviews"){
  let reviewQuery=scoped.from("aurora_legal_reviews").select("document_id,assigned_account_id,responsible,status,notes,updated_by,updated_at",{count:"exact"});
  if(p.id)reviewQuery=reviewQuery.eq("document_id",p.id);
  const [reviews,accounts]=await Promise.all([
   reviewQuery.order("updated_at",{ascending:false}).range(p.offset,p.offset+35),
   db.from("aurora_accounts").select("id,name").eq("workspace_id",auth.workspace_id).eq("active",true).order("name").limit(200),
  ]);if(reviews.error||accounts.error)return dbError(reviews.error||accounts.error);
  const ids=(reviews.data||[]).map(x=>x.document_id);
  const docs=ids.length?await db.from("legal_document_catalog").select(DOCUMENT_COLUMNS).in("id",ids):{data:[],error:null};
  if(docs.error)return dbError(docs.error);
  return json({items:(reviews.data||[]).map(x=>({...x,document:docs.data?.find(d=>d.id===x.document_id)})),accounts:accounts.data,total:reviews.count,next:(reviews.count||0)>p.offset+36?p.offset+36:null,can_review:auth.role!=="viewer"});
 }
 const doc=await db.from("legal_document_catalog").select(DOCUMENT_COLUMNS).eq("id",p.id!).maybeSingle();
 if(doc.error)return dbError(doc.error);if(!doc.data)return json({error:"Documento no encontrado"},404);
 if(p.mode==="versions"){
  const versions=await db.from("legal_document_catalog").select(DOCUMENT_COLUMNS,{count:"exact"}).eq("family_key",doc.data.family_key).order("fetched_at",{ascending:false}).order("id").range(p.offset,p.offset+35);
  if(versions.error)return dbError(versions.error);
  return json({document:doc.data,items:versions.data,total:versions.count,next:(versions.count||0)>p.offset+36?p.offset+36:null,grouping:doc.data.family_title?`Familia documental explícita: ${doc.data.family_title}. Asociación sustentada en los encabezados y la procedencia de los originales archivados. No determina vigencia ni acredita una reforma.`:"Agrupación por la misma URL de fuente. Una nueva huella no acredita una reforma ni determina vigencia."});
 }
 if(p.mode==="compare"){
  const other=await db.from("legal_document_catalog").select("id,family_key").eq("id",p.other!).maybeSingle();
  if(other.error)return dbError(other.error);if(!other.data)return json({error:"No se encontraron ambas versiones"},404);
  if(!doc.data.family_key||doc.data.family_key!==other.data.family_key)return json({error:"Selecciona versiones de la misma familia documental"},400);
  const r=await db.from("legal_documents").select("id,title,source_url,fetched_at,content_hash,full_text").in("id",[p.id!,p.other!]);
  if(r.error)return dbError(r.error);const left=r.data?.find(x=>x.id===p.id),right=r.data?.find(x=>x.id===p.other);
  if(!left||!right)return json({error:"No se encontraron ambas versiones"},404);
  const blocks=Math.max(1,Math.ceil(Math.max(left.full_text.length,right.full_text.length)/COMPARE_BLOCK));
  if(p.block>=blocks)return json({error:"Fragmento fuera del documento"},400);
  const start=p.block*COMPARE_BLOCK,parts=literalDiff(left.full_text.slice(start,start+COMPARE_BLOCK),right.full_text.slice(start,start+COMPARE_BLOCK));
  return json({left:{id:left.id,title:left.title,source_url:left.source_url,fetched_at:left.fetched_at,content_hash:left.content_hash},right:{id:right.id,title:right.title,source_url:right.source_url,fetched_at:right.fetched_at,content_hash:right.content_hash},parts,block:p.block,blocks,characters_per_block:COMPARE_BLOCK,note:"Comparación literal por fragmentos de texto. No interpreta consecuencias jurídicas; un desplazamiento de contenido puede aparecer como cambio."});
 }
 if(p.mode==="quality"){
  const r=await db.from("legal_document_quality").select("id,source_content_hash,pages_count,flagged_pages,missing_metadata,issues,checked_at,analyzer_version").eq("id",p.id!).maybeSingle();
  if(r.error)return dbError(r.error);return json({document:doc.data,quality:r.data});
 }
 const quality=await db.from("legal_document_quality").select("pages_count,flagged_pages,checked_at").eq("id",p.id!).maybeSingle();
 let query=db.from("legal_document_pages").select("id,page_number,text,ocr_applied,characters,issues",{count:"exact"}).eq("document_id",p.id!);
 if(p.page)query=query.eq("page_number",p.page);
 const pages=await query.order("page_number").range(p.page?0:p.offset,p.page?0:p.offset+35);
 if(quality.error||pages.error)return dbError(quality.error||pages.error);
 return json({document:doc.data,quality:quality.data,items:(pages.data||[]).map(x=>({...x,headings:documentHeadings(x.text),text:x.text.slice(0,p.page?100000:500),truncated:x.text.length>(p.page?100000:500)})),total:pages.count,next:!p.page&&(pages.count||0)>p.offset+36?p.offset+36:null});
}
