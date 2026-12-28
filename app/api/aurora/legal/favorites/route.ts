import {NextRequest} from "next/server";
import {z} from "zod";
import {requireAurora,json,dbError} from "@/lib/aurora/server";
import {auroraDb} from "@/lib/aurora/scope";
import {getSupabaseAdmin} from "@/lib/supabase-server";
import {favoriteInput} from "@/lib/aurora/legal-workbench";
import {DOCUMENT_COLUMNS} from "@/lib/aurora/legal-catalog-server";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const auth=await requireAurora(req);if(!auth.ok)return auth.res;
 const input=z.object({offset:z.coerce.number().int().min(0).max(500).default(0)}).strict().safeParse(Object.fromEntries(req.nextUrl.searchParams));if(!input.success)return json({error:"Página de favoritos inválida"},400);
 const offset=input.data.offset;
 const r=await auroraDb(auth).from("aurora_legal_favorites").select("document_id,created_at",{count:"exact"}).eq("principal_key",auth.account_id||"owner").order("created_at",{ascending:false}).range(offset,offset+35);
 if(r.error)return dbError(r.error);if(!r.data?.length)return json({items:[],total:r.count||0,next:null});
 const docs=await getSupabaseAdmin().from("legal_document_catalog").select(DOCUMENT_COLUMNS).in("id",r.data.map(x=>x.document_id)).order("title");
 return docs.error?dbError(docs.error):json({items:docs.data,total:r.count,next:(r.count||0)>offset+36?offset+36:null});
}
export async function POST(req:NextRequest){
 const auth=await requireAurora(req);if(!auth.ok)return auth.res;
 let raw:string;try{raw=await req.text();}catch{return json({error:"Solicitud inválida"},400);}if(raw.length>1500)return json({error:"Solicitud demasiado grande"},413);
 let body:unknown;try{body=JSON.parse(raw);}catch{return json({error:"Solicitud inválida"},400);}const p=favoriteInput.safeParse(body);if(!p.success)return json({error:"Preferencia inválida"},400);
 const db=auroraDb(auth),principal=auth.account_id||"owner";
 if(!p.data.favorite){const r=await db.from("aurora_legal_favorites").delete().eq("principal_key",principal).eq("document_id",p.data.document_id);return r.error?dbError(r.error):json({ok:true,favorite:false});}
 const doc=await getSupabaseAdmin().from("legal_documents").select("id").eq("id",p.data.document_id).maybeSingle();if(doc.error)return dbError(doc.error);if(!doc.data)return json({error:"Documento no encontrado"},404);
 const current=await db.from("aurora_legal_favorites").select("document_id",{count:"exact"}).eq("principal_key",principal).range(0,499);if(current.error)return dbError(current.error);
 if(current.data?.some(x=>x.document_id===p.data.document_id))return json({ok:true,favorite:true});
 if((current.count||0)>=500)return json({error:"Se admiten hasta 500 favoritos por usuario"},409);
 const r=await db.from("aurora_legal_favorites").insert({principal_key:principal,document_id:p.data.document_id});
 if(r.error&&r.error.code!=="23505")return dbError(r.error);return json({ok:true,favorite:true});
}
