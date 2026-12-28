import {NextRequest} from "next/server";
import {requireAurora,json,dbError} from "@/lib/aurora/server";
import {auroraDb} from "@/lib/aurora/scope";
import {getSupabaseAdmin} from "@/lib/supabase-server";
import {reviewInput} from "@/lib/aurora/legal-workbench";
export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
 const auth=await requireAurora(req);if(!auth.ok)return auth.res;
 if(auth.role==="viewer")return json({error:"La asignación requiere permiso de edición"},403);
 let raw:string;try{raw=await req.text();}catch{return json({error:"Solicitud inválida"},400);}if(raw.length>8000)return json({error:"Solicitud demasiado grande"},413);
 let body:unknown;try{body=JSON.parse(raw);}catch{return json({error:"Solicitud inválida"},400);}const p=reviewInput.safeParse(body);if(!p.success)return json({error:p.error.issues[0]?.message||"Revisión inválida"},400);
 const {document_id,updated_at,...values}=p.data,db=auroraDb(auth);
 const doc=await getSupabaseAdmin().from("legal_documents").select("id").eq("id",document_id).maybeSingle();if(doc.error)return dbError(doc.error);if(!doc.data)return json({error:"Documento no encontrado"},404);
 if(values.assigned_account_id){
  const account=await getSupabaseAdmin().from("aurora_accounts").select("id,name").eq("workspace_id",auth.workspace_id).eq("active",true).eq("id",values.assigned_account_id).maybeSingle();
  if(account.error)return dbError(account.error);if(!account.data)return json({error:"El responsable no pertenece a esta empresa o está inactivo"},409);
  values.responsible=account.data.name;
 }
 const row={...values,document_id,updated_by:auth.account_id||"owner",updated_at:new Date().toISOString()};
 const r=updated_at?await db.from("aurora_legal_reviews").update(row).eq("document_id",document_id).eq("updated_at",updated_at).select("document_id,responsible,assigned_account_id,status,notes,updated_by,updated_at").maybeSingle():await db.from("aurora_legal_reviews").insert(row).select("document_id,responsible,assigned_account_id,status,notes,updated_by,updated_at").maybeSingle();
 if(r.error?.code==="23505")return json({error:"Otra persona ya creó la revisión. Recarga la bandeja."},409);if(r.error)return dbError(r.error);if(!r.data)return json({error:"La revisión cambió. Recarga antes de guardar."},409);
 return json({item:r.data,notice:"Seguimiento guardado. El documento conserva su estado jurídico original."});
}
