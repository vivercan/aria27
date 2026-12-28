import {NextRequest} from "next/server";
import {requireAurora,json,dbError} from "@/lib/aurora/server";
import {getSupabaseAdmin} from "@/lib/supabase-server";
import {bundleInput,safeArchiveName,BUNDLE_LIMIT,PDF_LIMIT} from "@/lib/aurora/legal-workbench";
export const dynamic="force-dynamic";
/** Returns an authenticated manifest. The browser verifies every original before assembling the ZIP. */
export async function POST(req:NextRequest){
 const auth=await requireAurora(req);if(!auth.ok)return auth.res;
 let raw:string;try{raw=await req.text();}catch{return json({error:"Solicitud inválida"},400);}if(raw.length>1800)return json({error:"Solicitud demasiado grande"},413);
 let body:unknown;try{body=JSON.parse(raw);}catch{return json({error:"Solicitud inválida"},400);}const p=bundleInput.safeParse(body);if(!p.success)return json({error:"Selecciona de uno a diez documentos distintos"},400);
 const r=await getSupabaseAdmin().from("legal_documents").select("id,title,source_url,fetched_at,content_hash,storage_path,review_status").in("id",p.data.ids);
 if(r.error)return dbError(r.error);if(r.data?.length!==p.data.ids.length)return json({error:"Uno de los documentos ya no está disponible. No se preparó un paquete parcial."},404);
 const items=[];for(const id of p.data.ids){const d=r.data.find(x=>x.id===id)!;
  if(!/^legal-raw\/originals\/[a-f0-9]{2}\/[a-f0-9]{64}\.(pdf|html|docx)$/.test(d.storage_path)||!d.storage_path.startsWith("legal-raw/originals/"+d.content_hash.slice(0,2)+"/"+d.content_hash+"."))return json({error:"Referencia de archivo inconsistente"},409);
  const extension=d.storage_path.split(".").at(-1)!;items.push({id:d.id,title:d.title,source_url:d.source_url,fetched_at:d.fetched_at,content_hash:d.content_hash,review_status:d.review_status,filename:safeArchiveName(d.title,d.id,extension),download_url:"/api/aurora/legal/download?kind=document&id="+d.id});
 }
 return json({items,max_total_bytes:BUNDLE_LIMIT,max_file_bytes:PDF_LIMIT,notice:"Se crea el ZIP sólo después de verificar todas las huellas; no modifica el estado de revisión."});
}
