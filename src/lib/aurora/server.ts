import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { AURORA_SESSION_COOKIE, verifyAuroraSession } from "./access";
import { permittedAuroraRequest } from "./scope";

export const AURORA_ORIGINS = new Set(["https://aria.jjcrm27.com", "https://aurora.jjcrm27.com", "https://aria-jjcrm27.vercel.app"]);
export function auroraOriginAllowed(origin: string) {
  if (AURORA_ORIGINS.has(origin)) return true;
  if (/^https:\/\/aria-jjcrm27-[a-z0-9-]+\.vercel\.app$/.test(origin)) return true;
  if (process.env.NODE_ENV !== "production") {
    try { const u = new URL(origin); return u.protocol === "http:" && ["localhost","127.0.0.1"].includes(u.hostname); } catch { return false; }
  }
  return false;
}
export async function requireAurora(req: NextRequest) {
  if (!["GET","HEAD"].includes(req.method) && !auroraOriginAllowed(req.headers.get("origin") || "")) return {ok:false as const,res:NextResponse.json({error:"Origen no autorizado"},{status:403})};
  let identity;
  try { identity = await verifyAuroraSession(req.cookies.get(AURORA_SESSION_COOKIE)?.value); }
  catch { return {ok:false as const,res:json({error:"No se pudo validar la sesión"},503)}; }
  if (!identity) return {ok:false as const,res:json({error:"Inicia sesión en Aurora"},401)};
  if (!permittedAuroraRequest(identity.role, req.method, req.nextUrl.pathname, !!identity.account_id)) return {ok:false as const,res:json({error:"Tu cuenta no tiene permiso para esta operación"},403)};
  const auth = {ok:true as const,...identity};
  const rl = checkRateLimit(auth.email,{key:"aurora:" + req.method,max:req.method==="GET"?120:45,windowMs:60_000});
  if (!rl.allowed) return {ok:false as const,res:rateLimitResponse(rl)};
  return auth;
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store", "Vary":"Cookie"}});
}
export function dbError(error: {code?: string} | null) {
  if (error?.code === "23503") return json({error:"El registro relacionado ya no está disponible"},409);
  if (error?.code === "23505") return json({error:"Este registro ya existe"},409);
  console.error("[AURORA] Database operation failed",error?.code || "unknown");
  return json({error:"No fue posible guardar o consultar. Intenta nuevamente."},500);
}
