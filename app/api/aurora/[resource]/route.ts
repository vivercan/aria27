import { NextRequest } from "next/server";
import { z } from "zod";
import { auroraDb } from "@/lib/aurora/scope";
import { sameFields } from "@/lib/aurora/save-record";
import { isResource, schemas, tables } from "@/lib/aurora/schema";
import { requireAurora, json, dbError } from "@/lib/aurora/server";

export const dynamic = "force-dynamic";
type Context = {params:Promise<{resource:string}>};

export async function GET(req: NextRequest, ctx: Context) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const {resource} = await ctx.params; if (!isResource(resource)) return json({error:"Recurso desconocido"},404);
  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    if (!z.uuid().safeParse(id).success) return json({error:"Registro inválido"},400);
    const result = await auroraDb(auth).from(tables[resource]).select("*").eq("id",id).maybeSingle();
    if (result.error) return dbError(result.error);
    return result.data ? json({item:result.data}) : json({error:"Registro no encontrado"},404);
  }
  const offset = Number(req.nextUrl.searchParams.get("offset") || 0);
  if (!Number.isInteger(offset) || offset < 0) return json({error:"Página inválida"},400);
  let query=auroraDb(auth).from(tables[resource]).select("*",{count:"exact"}).order("created_at",{ascending:false}).order("id").range(offset,offset+199);
  const q=(req.nextUrl.searchParams.get("q")||"").trim().slice(0,200);
  if(q && resource==="candidates")query=query.textSearch("search_text",q,{config:"spanish",type:"websearch"});
  else if(q && ["people","vacancies","cases"].includes(resource))query=query.ilike(resource==="people"?"full_name":"title","%"+q.replace(/[\\%_]/g,"\\$&")+"%");
  const stage=(req.nextUrl.searchParams.get("stage")||"").slice(0,30);
  if(stage && resource==="candidates")query=query.eq("stage",stage);
  const candidate=req.nextUrl.searchParams.get("candidate_id");
  if(candidate && resource==="evaluations") {
    if(!z.uuid().safeParse(candidate).success)return json({error:"Candidato inválido"},400);
    query=query.eq("candidate_id",candidate);
  }
  const {data,error,count} = await query;
  if (error) return dbError(error);
  return json({items:data,total:count,next:count && offset+200<count ? offset+200 : null});
}

export async function POST(req: NextRequest, ctx: Context) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const {resource} = await ctx.params; if (!isResource(resource)) return json({error:"Recurso desconocido"},404);
  const parsed = schemas[resource].safeParse(await req.json().catch(()=>null));
  if (!parsed.success) return json({error:parsed.error.issues.map(x=>`${x.path.join(".")}: ${x.message}`).join(" · ")},400);
  const requestId = req.headers.get("X-Aurora-Request-Id");
  if (requestId && !z.uuid().safeParse(requestId).success) return json({error:"Referencia de captura inválida"},400);
  const db = auroraDb(auth);
  const {data,error} = await db.from(tables[resource]).insert({...parsed.data,...(requestId?{id:requestId}:{}),created_by:auth.email,updated_by:auth.email}).select().single();
  if (error?.code === "23505" && requestId) {
    const existing = await db.from(tables[resource]).select("*").eq("id",requestId).maybeSingle();
    if (existing.data?.created_by === auth.email && sameFields(existing.data,parsed.data)) return json({item:existing.data},200);
    return json({error:"La captura ya existe con otros datos. Recarga el listado antes de continuar."},409);
  }
  if (error) return dbError(error);
  return json({item:data},201);
}
