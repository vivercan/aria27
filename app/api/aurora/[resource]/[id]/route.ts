import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { isResource, schemas, tables } from "@/lib/aurora/schema";
import { requireAurora, json, dbError } from "@/lib/aurora/server";

export const dynamic = "force-dynamic";
export async function PATCH(req: NextRequest, ctx:{params:Promise<{resource:string;id:string}>}) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const {resource,id}=await ctx.params;
  if (!isResource(resource) || !z.uuid().safeParse(id).success) return json({error:"Registro desconocido"},404);
  const body=await req.json().catch(()=>null);
  const envelope=z.object({values:z.unknown(),updated_at:z.iso.datetime({offset:true})}).strict().safeParse(body);
  if (!envelope.success) return json({error:"Recarga el registro antes de editarlo"},400);
  const parsed=schemas[resource].safeParse(envelope.data.values);
  if (!parsed.success) return json({error:parsed.error.issues.map(x=>`${x.path.join(".")}: ${x.message}`).join(" · ")},400);
  if (resource==="time_entries" && !(parsed.data as {correction_reason?:string}).correction_reason?.trim()) return json({error:"Explica el motivo de la corrección; el registro original se conserva en el historial"},400);
  const {data,error}=await getSupabaseAdmin().from(tables[resource]).update({...parsed.data,updated_by:auth.email}).eq("id",id).eq("updated_at",envelope.data.updated_at).select().maybeSingle();
  if (error) return dbError(error);
  if (!data) return json({error:"Otra persona actualizó este registro. Cierra y vuelve a abrirlo."},409);
  return json({item:data});
}
