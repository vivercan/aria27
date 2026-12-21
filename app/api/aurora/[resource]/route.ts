import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { isResource, schemas, tables } from "@/lib/aurora/schema";
import { requireAurora, json, dbError } from "@/lib/aurora/server";

export const dynamic = "force-dynamic";
type Context = {params:Promise<{resource:string}>};

export async function GET(req: NextRequest, ctx: Context) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const {resource} = await ctx.params; if (!isResource(resource)) return json({error:"Recurso desconocido"},404);
  const offset = Number(req.nextUrl.searchParams.get("offset") || 0);
  if (!Number.isInteger(offset) || offset < 0) return json({error:"Página inválida"},400);
  let query=getSupabaseAdmin().from(tables[resource]).select("*",{count:"exact"}).order("created_at",{ascending:false}).order("id").range(offset,offset+199);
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
  const {data,error} = await getSupabaseAdmin().from(tables[resource]).insert({...parsed.data,created_by:auth.email,updated_by:auth.email}).select().single();
  if (error) return dbError(error);
  return json({item:data},201);
}
