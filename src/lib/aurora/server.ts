import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth-api";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { canUseAurora } from "./schema";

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
  const auth = await requireUser(req);
  if (!auth.ok) return auth;
  if (!canUseAurora(auth.role)) return {ok:false as const,res:NextResponse.json({error:"AURORA requiere acceso de Dirección, Administración o RH"},{status:403})};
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
