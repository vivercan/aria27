import { NextRequest } from "next/server";
import { requireAurora, json } from "@/lib/aurora/server";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest) {
  const auth=await requireAurora(req); if(!auth.ok)return auth.res;
  return json({user:{email:auth.email,role:auth.role,name:auth.name},ai:!!process.env.ANTHROPIC_API_KEY,workspace:"AURORA RH"});
}
