import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { auroraOriginAllowed, json, requireAurora } from "@/lib/aurora/server";
import { auroraSessionCookie, createAuroraSession, takeAuroraLoginAttempt, verifyAuroraPassword } from "@/lib/aurora/access";
import { auroraIntegration } from "@/lib/aurora/attendance-server";
import { recoveryConfigured, redeemRecovery, sendRecoveryLink, takeRecoveryAttempt } from "@/lib/aurora/recovery";
import { getClientIdentifier } from "@/lib/rate-limit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const payload = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request") }).strict(),
  z.object({ action: z.literal("redeem"), token: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
  z.object({ action: z.literal("configure"), email: z.email().max(254), password: z.string().min(1).max(256) }).strict(),
]);
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  try {
    const config = await auroraIntegration();
    const { data, error } = await getSupabaseAdmin().from("aurora_recovery_contacts").select("email,pending_email,verified_at").eq("tenant_id", config.tenant_id).maybeSingle();
    if (error) throw error;
    return json({ configured: recoveryConfigured(), contact: data });
  } catch { return json({ error: "Recuperación todavía no disponible." }, 503); }
}
export async function POST(req: NextRequest) {
  if (!auroraOriginAllowed(req.headers.get("origin") || "")) return json({ error: "Origen no autorizado." }, 403);
  const parsed = payload.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Datos no válidos." }, 400);
  const input = parsed.data;
  try {
    if (input.action === "redeem") {
      if (!await takeAuroraLoginAttempt(`recovery-redeem:${getClientIdentifier(req)}`)) return json({ error: "Espera antes de intentar nuevamente." }, 429);
      const purpose = await redeemRecovery(input.token);
      if (!purpose) return json({ error: "El enlace venció o ya se utilizó. Solicita uno nuevo." }, 400);
      const response = json({ ok: true, purpose });
      if (purpose === "recover") response.headers.set("Set-Cookie", auroraSessionCookie(await createAuroraSession()));
      return response;
    }
    if (input.action === "request") {
      // Generic response: no recipient or account configuration disclosed publicly.
      const response = () => json({ message: "Si hay un correo verificado, recibirás un enlace. Revisa también correo no deseado." }, 202);
      if (!recoveryConfigured() || !await takeRecoveryAttempt("request")) return response();
      try {
        const config = await auroraIntegration();
        const { data } = await getSupabaseAdmin().from("aurora_recovery_contacts").select("email,verified_at").eq("tenant_id", config.tenant_id).maybeSingle();
        if (data?.email && data.verified_at) await sendRecoveryLink(config.tenant_id, data.email, "recover");
      } catch { console.error("[AURORA] Recovery delivery unavailable"); }
      return response();
    }
    const auth = await requireAurora(req); if (!auth.ok) return auth.res;
    if (!recoveryConfigured()) return json({ error: "El envío de recuperación está pendiente de habilitación y prueba." }, 503);
    if (!await takeRecoveryAttempt("configure")) return json({ error: "Límite de intentos alcanzado. Intenta más tarde." }, 429);
    if (!await verifyAuroraPassword(input.password)) return json({ error: "Confirma la contraseña de Aurora." }, 401);
    const config = await auroraIntegration();
    const { error } = await getSupabaseAdmin().from("aurora_recovery_contacts").upsert({ tenant_id: config.tenant_id, pending_email: input.email.toLowerCase() });
    if (error) throw error;
    await sendRecoveryLink(config.tenant_id, input.email.toLowerCase(), "verify_email");
    return json({ ok: true, message: "Revisa el enlace enviado al correo indicado para activarlo." });
  } catch { return json({ error: "No se pudo completar la recuperación. Intenta más tarde." }, 503); }
}
