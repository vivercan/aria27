import { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { getClientIdentifier } from "@/lib/rate-limit";
import { auroraOriginAllowed, json } from "@/lib/aurora/server";
import { hashAuroraPassword, takeAuroraLoginAttempt } from "@/lib/aurora/access";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  if (!auroraOriginAllowed(req.headers.get("origin") || "")) return json({ error: "Origen no autorizado" }, 403);
  try {
    if (!await takeAuroraLoginAttempt("activate:" + getClientIdentifier(req))) return json({ error: "Espera antes de intentar de nuevo" }, 429);
    const raw = await req.text(); if (raw.length > 2048) return json({ error: "Solicitud demasiado grande" }, 413);
    const p = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password: z.string().min(12).max(256) }).strict().safeParse(JSON.parse(raw));
    if (!p.success) return json({ error: "El enlace debe ser válido y la contraseña tener al menos 12 caracteres" }, 400);
    const hash = createHash("sha256").update(p.data.token).digest("hex"), db = getSupabaseAdmin();
    const invitation = await db.from("aurora_account_invites").select("account_id").eq("token_hash", hash).is("used_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (invitation.error || !invitation.data) return json({ error: "El enlace venció o ya se utilizó. Solicita uno nuevo al administrador." }, 400);
    const result = await db.rpc("aurora_redeem_account_invite", { p_hash: hash, p_password: await hashAuroraPassword(p.data.password) });
    if (result.error || !result.data) return json({ error: "El enlace ya no está disponible" }, 409);
    return json({ ok: true });
  } catch { return json({ error: "No se pudo activar la cuenta. Intenta nuevamente." }, 400); }
}
