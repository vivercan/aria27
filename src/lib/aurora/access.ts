import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase-server";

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

export async function takeAuroraLoginAttempt(identifier: string, global = false) {
  const { data, error } = await getSupabaseAdmin().rpc("aurora_take_login_attempt", {
    bucket_key: digest(global ? "aurora-login:global" : "aurora-login:" + identifier),
    max_attempts: global ? 60 : 15,
    window_seconds: global ? 300 : 900,
  });
  if (error) throw new Error("Login limiter unavailable");
  return data === true;
}

export async function createAuroraSession() {
  if (!auroraAccessConfigured()) throw new Error("Aurora access unavailable");
  const token = randomBytes(32).toString("hex");
  const { error } = await getSupabaseAdmin().from("aurora_sessions").insert({
    token_hash: digest(token),
    credential_version: digest(process.env.AURORA_ACCESS_PASSWORD_HASH!),
    expires_at: new Date(Date.now() + AURORA_SESSION_TTL * 1000).toISOString(),
  });
  if (error) throw new Error("Session could not be saved");
  return token;
}

export async function verifyAuroraSession(token: string | undefined) {
  if (!token || !/^[a-f0-9]{64}$/.test(token) || !auroraAccessConfigured()) return null;
  const { data, error } = await getSupabaseAdmin().from("aurora_sessions")
    .select("expires_at,revoked_at,credential_version")
    .eq("token_hash", digest(token)).maybeSingle();
  if (error) throw new Error("Session could not be checked");
  if (!data || data.revoked_at || !Number.isFinite(Date.parse(data.expires_at)) ||
      Date.parse(data.expires_at) <= Date.now() ||
      data.credential_version !== digest(process.env.AURORA_ACCESS_PASSWORD_HASH!)) return null;
  return AURORA_IDENTITY;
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
