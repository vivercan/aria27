import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest) {
  const auth=await requireAurora(req);if(!auth.ok)return auth.res;
  const id=req.nextUrl.searchParams.get("id");
  if(!id||!z.uuid().safeParse(id).success)return json({error:"Registro inválido"},400);
  const {data,error}=await getSupabaseAdmin().from("aurora_audit").select("id,table_name,record_id,action,actor,created_at,previous_time_entry").eq("record_id",id).order("created_at",{ascending:false}).limit(100);
  if(error)return dbError(error);return json({items:data});
}
