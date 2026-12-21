import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest) {
  const auth=await requireAurora(req); if(!auth.ok)return auth.res;
  const db=getSupabaseAdmin();
  const {data,error}=await db.from("users").select("name,display_name").eq("email",auth.email).maybeSingle();
  if(error)return dbError(error);
  return json({user:{email:auth.email,role:auth.role,name:data?.display_name||data?.name||auth.email},ai:!!process.env.ANTHROPIC_API_KEY,workspace:"AURORA RH"});
}
