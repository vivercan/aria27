import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { auroraAccessConfigured } from "./access";

export const recoveryHash = (v: string) => createHash("sha256").update(v).digest("hex");
export function recoveryConfigured() {
  return process.env.AURORA_RECOVERY_ENABLED === "true" && auroraAccessConfigured() &&
    !!process.env.ZOHO_EMAIL && !!process.env.ZOHO_PASSWORD;
}
export async function takeRecoveryAttempt(bucket: string) {
  const { data, error } = await getSupabaseAdmin().rpc("aurora_take_login_attempt", {
    bucket_key: recoveryHash(`aurora-recovery:${bucket}`), max_attempts: 3, window_seconds: 3600,
  });
  if (error) throw new Error("Recovery limiter unavailable");
  return data === true;
}
export async function sendRecoveryLink(tenant: string, email: string, purpose: "verify_email" | "recover") {
  if (!recoveryConfigured()) throw new Error("Recovery unavailable");
  const db = getSupabaseAdmin(), token = randomBytes(32).toString("hex"), hash = recoveryHash(token);
  const { error } = await db.from("aurora_recovery_tokens").insert({
    token_hash: hash, tenant_id: tenant, email, purpose,
    credential_version: recoveryHash(process.env.AURORA_ACCESS_PASSWORD_HASH!),
  });
  if (error) throw new Error("Could not prepare recovery");
  const transport = nodemailer.createTransport({
    host: "smtppro.zoho.com", port: 465, secure: true,
    auth: { user: process.env.ZOHO_EMAIL, pass: process.env.ZOHO_PASSWORD },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });
  try {
    const result = await transport.sendMail({
      from: { name: "Aurora RH", address: process.env.ZOHO_EMAIL! }, to: email,
      subject: purpose === "verify_email" ? "Confirma tu correo de recuperación de Aurora" : "Tu enlace de acceso a Aurora",
      text: `Solicitaste ${purpose === "verify_email" ? "verificar este correo" : "recuperar el acceso"} en Aurora RH.\n\nAbre el enlace y pulsa Continuar:\nhttps://aurora.jjcrm27.com/aurora-rh/recover#token=${token}\n\nCaduca en 10 minutos y solo se puede usar una vez. Si no lo solicitaste, ignora este correo.`,
    });
    if (!result.accepted?.length) throw new Error("Mail not accepted");
  } catch {
    await db.from("aurora_recovery_tokens").update({ used_at: new Date().toISOString() }).eq("token_hash", hash);
    throw new Error("Recovery email could not be sent");
  } finally { transport.close(); }
}
export async function redeemRecovery(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token) || !recoveryConfigured()) return null;
  const { data, error } = await getSupabaseAdmin().rpc("aurora_redeem_recovery", {
    p_hash: recoveryHash(token), p_version: recoveryHash(process.env.AURORA_ACCESS_PASSWORD_HASH!),
  });
  if (error) throw new Error("Recovery unavailable");
  return data as "verify_email" | "recover" | null;
}
