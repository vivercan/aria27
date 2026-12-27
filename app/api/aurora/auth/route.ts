import { NextRequest } from "next/server";
import { z } from "zod";
import { getClientIdentifier } from "@/lib/rate-limit";
import { auroraOriginAllowed, json } from "@/lib/aurora/server";
import { AURORA_SESSION_COOKIE, auroraAccessConfigured, auroraSessionCookie, createAuroraSession, revokeAuroraSession, takeAuroraLoginAttempt, verifyAuroraPassword, verifyAuroraAccount } from "@/lib/aurora/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const credentials = z.object({ username: z.string().trim().min(1).max(120), password: z.string().min(1).max(256) }).strict();

export async function POST(req: NextRequest) {
  if (!auroraOriginAllowed(req.headers.get("origin") || "")) return json({ error: "Origen no autorizado" }, 403);
  if (!auroraAccessConfigured()) return json({ error: "El acceso de Aurora aún no está configurado" }, 503);
  try {
    if (!(await takeAuroraLoginAttempt(getClientIdentifier(req))) || !(await takeAuroraLoginAttempt("", true))) {
      const response = json({ error: "Demasiados intentos. Intenta nuevamente en 15 minutos." }, 429);
      response.headers.set("Retry-After", "900");
      return response;
    }
    if (Number(req.headers.get("content-length")) > 2048) return json({ error: "Solicitud demasiado grande" }, 413);
    const raw = await req.text();
    if (raw.length > 2048) return json({ error: "Solicitud demasiado grande" }, 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return json({ error: "Escribe tu usuario y contraseña" }, 400); }
    const parsed = credentials.safeParse(body);
    if (!parsed.success) return json({ error: "Escribe tu usuario y contraseña" }, 400);
    const legacy = parsed.data.username.toLowerCase() === "aurora";
    const account = legacy ? null : await verifyAuroraAccount(parsed.data.username, parsed.data.password);
    if (legacy ? !await verifyAuroraPassword(parsed.data.password) : !account) return json({ error: "Usuario o contraseña incorrectos" }, 401);
    // Rotate any old Aurora session after a successful credential check.
    await revokeAuroraSession(req.cookies.get(AURORA_SESSION_COOKIE)?.value);
    const token = await createAuroraSession(account || undefined);
    const response = json({ ok: true, redirect: "/aurora-rh" });
    response.headers.set("Set-Cookie", auroraSessionCookie(token));
    return response;
  } catch {
    console.error("[AURORA] Access service unavailable");
    return json({ error: "No se pudo iniciar sesión. Intenta nuevamente." }, 503);
  }
}

export async function DELETE(req: NextRequest) {
  if (!auroraOriginAllowed(req.headers.get("origin") || "")) return json({ error: "Origen no autorizado" }, 403);
  try {
    await revokeAuroraSession(req.cookies.get(AURORA_SESSION_COOKIE)?.value);
    const response = json({ ok: true });
    response.headers.set("Set-Cookie", auroraSessionCookie("", true));
    return response;
  } catch { return json({ error: "No se pudo cerrar la sesión. Intenta nuevamente." }, 503); }
}
