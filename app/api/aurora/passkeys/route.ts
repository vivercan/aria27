import {NextRequest} from "next/server";
import {requireAurora,json,dbError} from "@/lib/aurora/server";
import {getSupabaseAdmin} from "@/lib/supabase-server";
import {passkeyVersion} from "@/lib/aurora/passkeys";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){const auth=await requireAurora(req);if(!auth.ok)return auth.res;const {data,error}=await getSupabaseAdmin().from("aurora_passkeys").select("id,device_name,rp_id,created_at,last_used_at").eq("credential_version",passkeyVersion()).is("revoked_at",null).order("created_at",{ascending:false}).limit(100);return error?dbError(error):json({items:data||[]});}
export async function DELETE(req:NextRequest){const auth=await requireAurora(req);if(!auth.ok)return auth.res;const id=req.nextUrl.searchParams.get("id");if(!id||!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Selecciona el dispositivo"},400);const {error}=await getSupabaseAdmin().from("aurora_passkeys").update({revoked_at:new Date().toISOString()}).eq("id",id).eq("credential_version",passkeyVersion());return error?dbError(error):json({ok:true});}
