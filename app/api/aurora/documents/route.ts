import { NextRequest } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const BUCKET="aurora-rh";
const COLUMNS="id,name,mime_type,size_bytes,category,candidate_id,person_id,evaluation_id,created_at,created_by,updated_at,expires_on,supersedes_id,content_sha256";
const TYPES:Record<string,string>={"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","text/plain":"txt","application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx"};
export async function GET(req:NextRequest) {
 const auth=await requireAurora(req);if(!auth.ok)return auth.res;
 const db=auroraDb(auth),id=req.nextUrl.searchParams.get("id");
 const history=req.nextUrl.searchParams.get("history");
 if(history){
  if(!z.uuid().safeParse(history).success)return json({error:"Archivo inválido"},400);
  const result=await db.rpc("aurora_document_versions",{p_workspace:auth.workspace_id,p_document:history},{count:"exact"}).select(COLUMNS).limit(200);
  if(result.error)return dbError(result.error);
  return json({items:result.data,total:result.count,truncated:(result.count||0)>200});
 }
 if(id){
  if(!z.uuid().safeParse(id).success)return json({error:"Archivo inválido"},400);
  if(req.nextUrl.searchParams.get("metadata")==="1"){
   const result=await db.from("aurora_documents").select(COLUMNS).eq("id",id).maybeSingle();
   if(result.error)return dbError(result.error);
   return result.data?json({item:result.data}):json({error:"Archivo no encontrado"},404);
  }
  const {data,error}=await db.from("aurora_documents").select("id,name,storage_path").eq("id",id).maybeSingle();
  if(error)return dbError(error);if(!data)return json({error:"Archivo no encontrado"},404);
  const signed=await db.storage.from(BUCKET).createSignedUrl(data.storage_path,60,{download:data.name});
  if(signed.error)return json({error:"No se pudo abrir el documento"},502);
  return json({url:signed.data.signedUrl});
 }
 const offset=Number(req.nextUrl.searchParams.get("offset")||0);if(!Number.isInteger(offset)||offset<0)return json({error:"Página inválida"},400);
 const {data,error,count}=await db.from("aurora_documents").select(COLUMNS,{count:"exact"}).order("created_at",{ascending:false}).order("id").range(offset,offset+199);
 if(error)return dbError(error);return json({items:data,total:count,next:count&&offset+200<count?offset+200:null});
}
export async function POST(req:NextRequest){
 const auth=await requireAurora(req);if(!auth.ok)return auth.res;
 const form=await req.formData().catch(()=>null);if(!form)return json({error:"Archivo inválido"},400);
 const file=form.get("file");if(!(file instanceof File)||!file.size||file.size>4*1024*1024||!TYPES[file.type])return json({error:"Usa PDF, JPG, PNG, TXT o DOCX de hasta 4 MB"},400);
 const body=z.object({category:z.string().trim().max(100),supersedes_id:z.union([z.uuid(),z.literal("")]),expires_on:z.union([z.iso.date(),z.literal("")]),candidate_id:z.union([z.uuid(),z.literal("")]),person_id:z.union([z.uuid(),z.literal("")]),evaluation_id:z.union([z.uuid(),z.literal("")])}).safeParse(Object.fromEntries(["category","candidate_id","person_id","evaluation_id","supersedes_id","expires_on"].map(k=>[k,String(form.get(k)||"")])));
 if(!body.success)return json({error:"Referencia de expediente inválida"},400);
 const b=body.data;if([b.candidate_id,b.person_id,b.evaluation_id].filter(Boolean).length>1)return json({error:"Selecciona un solo expediente"},400);
 const bytes=Buffer.from(await file.arrayBuffer());
 const valid=file.type==="text/plain"?!bytes.includes(0):file.type==="application/pdf"?bytes.subarray(0,5).toString()==="%PDF-":file.type==="image/png"?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):file.type==="image/jpeg"?bytes[0]===255&&bytes[1]===216:bytes[0]===80&&bytes[1]===75;
 if(!valid)return json({error:"El contenido no coincide con el tipo de archivo"},400);
 const requestId=req.headers.get("X-Aurora-Request-Id");
 if(requestId&&!z.uuid().safeParse(requestId).success)return json({error:"Referencia de carga inválida"},400);
 const id=requestId||randomUUID(),path=`documents/${auth.workspace_id}/${id}.${TYPES[file.type]}`,db=auroraDb(auth),sha256=createHash("sha256").update(bytes).digest("hex");
 if(requestId){
  const previous=await db.from("aurora_documents").select("id,name,created_at,created_by,content_sha256,candidate_id,person_id,evaluation_id,supersedes_id,expires_on,category").eq("id",id).maybeSingle();
  if(previous.error)return dbError(previous.error);
  if(previous.data){
   const p=previous.data;
   if(p.created_by!==auth.email||p.content_sha256!==sha256||p.candidate_id!==(b.candidate_id||null)||p.person_id!==(b.person_id||null)||p.evaluation_id!==(b.evaluation_id||null)||p.supersedes_id!==(b.supersedes_id||null)||p.expires_on!==(b.expires_on||null)||p.category!==(b.category||"documento"))return json({error:"La referencia de carga ya corresponde a otro archivo"},409);
   return json({item:{id:p.id,name:p.name,created_at:p.created_at}},200);
  }
 }
 for(const [key,table] of [["candidate_id","aurora_candidates"],["person_id","aurora_people"],["evaluation_id","aurora_evaluations"]] as const){
  if(b[key]){const linked=await db.from(table).select("id").eq("id",b[key]).maybeSingle();if(linked.error)return dbError(linked.error);if(!linked.data)return json({error:"El expediente no existe en tu empresa"},404);}
 }
 if(b.supersedes_id){
  const previous=await db.from("aurora_documents").select("id,candidate_id,person_id,evaluation_id").eq("id",b.supersedes_id).maybeSingle();
  if(previous.error)return dbError(previous.error);
  const prior=previous.data;
  if(!prior||(["candidate_id","person_id","evaluation_id"] as const).some(k=>prior[k]!==(b[k]||null)))return json({error:"La nueva versión debe conservar el mismo expediente"},400);
 }
 const name=file.name.replace(/[\x00-\x1f\\/]/g,"_").slice(0,180)||`documento.${TYPES[file.type]}`;
 const uploaded=await db.storage.from(BUCKET).upload(path,bytes,{contentType:file.type,upsert:false});
 if(uploaded.error){
  // A previous request may have stored the bytes before its response was interrupted.
  const existing=await db.storage.from(BUCKET).download(path);
  if(existing.error||!existing.data||createHash("sha256").update(Buffer.from(await existing.data.arrayBuffer())).digest("hex")!==sha256)return json({error:"No se confirmó la carga. Reintenta conservando la misma referencia."},502);
 }
 const {data,error}=await db.from("aurora_documents").insert({id,name,storage_path:path,content_sha256:sha256,mime_type:file.type,size_bytes:file.size,category:b.category||"documento",supersedes_id:b.supersedes_id||null,expires_on:b.expires_on||null,candidate_id:b.candidate_id||null,person_id:b.person_id||null,evaluation_id:b.evaluation_id||null,created_by:auth.email,updated_by:auth.email}).select("id,name,created_at").single();
 if(error){
  const confirmed=await db.from("aurora_documents").select("id,name,created_at,created_by,content_sha256,candidate_id,person_id,evaluation_id,supersedes_id,expires_on,category").eq("id",id).maybeSingle();
  const p=confirmed.data;
  if(p?.content_sha256===sha256&&p.created_by===auth.email&&p.candidate_id===(b.candidate_id||null)&&p.person_id===(b.person_id||null)&&p.evaluation_id===(b.evaluation_id||null)&&p.supersedes_id===(b.supersedes_id||null)&&p.expires_on===(b.expires_on||null)&&p.category===(b.category||"documento"))return json({item:{id:p.id,name:p.name,created_at:p.created_at},recovered:true});
  // Do not delete bytes after an ambiguous commit; a retry uses the same UUID and hash.
  return dbError(error);
 }
 return json({item:data},201);
}
