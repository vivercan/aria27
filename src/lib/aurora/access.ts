import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import type { AuroraPrincipal } from "./scope";

// This identity is accepted only by the Aurora API. It is never an ARIA user.
export const AURORA_SESSION_COOKIE = "__Host-aurora_session";
export const AURORA_SESSION_TTL = 8 * 60 * 60;
export const AURORA_IDENTITY = { email: "Aurora", name: "Aurora", role: "aurora" } as const;
const HASH_FORMAT = /^scrypt\$131072\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{128})$/;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function auroraAccessConfigured() {
  return HASH_FORMAT.test(process.env.AURORA_ACCESS_PASSWORD_HASH || "");
}

export async function verifyAuroraPassword(password: string, encoded = process.env.AURORA_ACCESS_PASSWORD_HASH || "") {
  const parts = HASH_FORMAT.exec(encoded);
  if (!parts || password.length > 256) return false;
  const actual = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, Buffer.from(parts[1], "hex"), 64,
      { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
  return timingSafeEqual(actual, Buffer.from(parts[2], "hex"));
}

export async function hashAuroraPassword(password: string) {
  if (password.length < 12 || password.length > 256) throw new Error("Usa una contraseña de 12 a 256 caracteres");
  const salt = randomBytes(16);
  const key = await new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 64,
    { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (error, value) => error ? reject(error) : resolve(value)));
  return `scrypt$131072$8$1$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyAuroraAccount(username: string, password: string) {
  const { data, error } = await getSupabaseAdmin().from("aurora_accounts")
    .select("id,workspace_id,username,name,role,password_hash,active").eq("username", username.toLowerCase()).maybeSingle();
  if (error) throw new Error("No se pudo validar el acceso individual");
  // Use the existing configured hash for equal-cost verification when an account is absent/inactive.
  const valid = await verifyAuroraPassword(password, data?.password_hash || process.env.AURORA_ACCESS_PASSWORD_HASH || "");
  return data?.active && data.password_hash && valid ? data : null;
}

export async function takeAuroraLoginAttempt(identifier: string, global = false) {
  const { data, error } = await getSupabaseAdmin().rpc("aurora_take_login_attempt", {
    bucket_key: digest(global ? "aurora-login:global" : "aurora-login:" + identifier),
    max_attempts: global ? 60 : 15,
    window_seconds: global ? 300 : 900,
  });
  if (error) throw new Error("Login limiter unavailable");
  return data === true;
}

export async function createAuroraSession(account?: { id: string; workspace_id: string; password_hash: string }) {
  if (!auroraAccessConfigured()) throw new Error("Aurora access unavailable");
  const token = randomBytes(32).toString("hex");
  const { error } = await getSupabaseAdmin().from("aurora_sessions").insert({
    token_hash: digest(token),
    credential_version: digest(account?.password_hash || process.env.AURORA_ACCESS_PASSWORD_HASH!),
    ...(account ? { account_id: account.id, workspace_id: account.workspace_id } : {}),
    expires_at: new Date(Date.now() + AURORA_SESSION_TTL * 1000).toISOString(),
  });
  if (error) throw new Error("Session could not be saved");
  return token;
}

export async function verifyAuroraSession(token: string | undefined): Promise<AuroraPrincipal | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token) || !auroraAccessConfigured()) return null;
  const { data, error } = await getSupabaseAdmin().from("aurora_sessions")
    .select("expires_at,revoked_at,credential_version,workspace_id,account_id")
    .eq("token_hash", digest(token)).maybeSingle();
  if (error) throw new Error("Session could not be checked");
  if (!data || data.revoked_at || !Number.isFinite(Date.parse(data.expires_at)) ||
      Date.parse(data.expires_at) <= Date.now() || !data.workspace_id) return null;
  const workspace = await getSupabaseAdmin().from("aurora_workspaces").select("active,legacy").eq("id", data.workspace_id).maybeSingle();
  if (workspace.error) throw new Error("Workspace could not be checked");
  if (!workspace.data?.active) return null;
  if (data.account_id) {
    const account = await getSupabaseAdmin().from("aurora_accounts").select("id,workspace_id,username,name,role,password_hash,active")
      .eq("id", data.account_id).eq("workspace_id", data.workspace_id).maybeSingle();
    if (account.error) throw new Error("Account could not be checked");
    const a = account.data;
    if (!a?.active || !a.password_hash || data.credential_version !== digest(a.password_hash)) return null;
    return { email: a.username, name: a.name, role: a.role, workspace_id: a.workspace_id, account_id: a.id };
  }
  if (!workspace.data.legacy || data.credential_version !== digest(process.env.AURORA_ACCESS_PASSWORD_HASH!)) return null;
  return { ...AURORA_IDENTITY, workspace_id: data.workspace_id, account_id: null };
}

export async function revokeAuroraSession(token: string | undefined) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  const { error } = await getSupabaseAdmin().from("aurora_sessions")
    .update({ revoked_at: new Date().toISOString() }).eq("token_hash", digest(token));
  if (error) throw new Error("Session could not be closed");
}

export function auroraSessionCookie(token: string, clear = false) {
  return `${AURORA_SESSION_COOKIE}=${clear ? "" : token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${clear ? 0 : AURORA_SESSION_TTL}`;
}
