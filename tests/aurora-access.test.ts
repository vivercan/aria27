import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomBytes, scryptSync } from "node:crypto";
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: vi.fn() }));
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { auroraSessionCookie, createAuroraSession, revokeAuroraSession, takeAuroraLoginAttempt, verifyAuroraPassword, verifyAuroraSession } from "@/lib/aurora/access";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
let verifier: string;
let saved: Record<string, unknown>;
let revoked = false;
const insert = vi.fn(async (value: Record<string, unknown>) => { saved = { workspace_id: "90000000-0000-4000-8000-000000000001", account_id: null, ...value }; return { error: null }; });
const eq = vi.fn(() => ({ maybeSingle: async () => ({ data: { ...saved, revoked_at: revoked ? new Date().toISOString() : null }, error: null }) }));
const update = vi.fn(() => ({ eq: async () => { revoked = true; return { error: null }; } }));
const rpc = vi.fn(async () => ({ data: true, error: null }));

beforeAll(() => {
  const salt = randomBytes(16);
  const hash = scryptSync("fixture-for-functional-tests", salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
  verifier = `scrypt$131072$8$1$${salt.toString("hex")}$${hash.toString("hex")}`;
});
beforeEach(() => {
  vi.clearAllMocks(); revoked = false;
  process.env.AURORA_ACCESS_PASSWORD_HASH = verifier;
  saved = { workspace_id: "90000000-0000-4000-8000-000000000001", account_id: null, expires_at: new Date(Date.now() + 60000).toISOString(), credential_version: digest(verifier) };
  vi.mocked(getSupabaseAdmin).mockReturnValue({ from: (table: string) => table === "aurora_workspaces" ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { active: true, legacy: true }, error: null }) }) }) } : ({ insert, select: () => ({ eq }), update }), rpc } as never);
  rpc.mockResolvedValue({ data: true, error: null });
});

describe("Acceso único de Aurora", () => {
  it("acepta la contraseña configurada y rechaza una diferente", async () => {
    expect(await verifyAuroraPassword("fixture-for-functional-tests")).toBe(true);
    expect(await verifyAuroraPassword("incorrect-password")).toBe(false);
  });
  it("no habilita acceso sin una configuración válida", async () => {
    delete process.env.AURORA_ACCESS_PASSWORD_HASH;
    expect(await verifyAuroraPassword("anything")).toBe(false);
    expect(await verifyAuroraSession("a".repeat(64))).toBeNull();
  });
  it("guarda solo el hash de sesión y usa una cookie propia", async () => {
    const token = await createAuroraSession();
    expect(token).toHaveLength(64);
    expect(saved.token_hash).toBe(digest(token));
    expect(saved.token_hash).not.toBe(token);
    const cookie = auroraSessionCookie(token);
    expect(cookie).toContain("__Host-aurora_session=");
    expect(cookie).not.toContain("__Host-aria_session");
    expect(cookie).toContain("HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800");
  });
  it("valida una sesión y deja de aceptarla al cerrar sesión", async () => {
    const token = await createAuroraSession();
    expect(await verifyAuroraSession(token)).toEqual({ email: "Aurora",workspace_id:"90000000-0000-4000-8000-000000000001",account_id:null, name: "Aurora", role: "aurora" });
    await revokeAuroraSession(token);
    expect(await verifyAuroraSession(token)).toBeNull();
  });
  it("rechaza sesiones vencidas y las anteriores a un cambio de contraseña", async () => {
    saved.expires_at = new Date(Date.now() - 1).toISOString();
    expect(await verifyAuroraSession("a".repeat(64))).toBeNull();
    saved.expires_at = new Date(Date.now() + 60000).toISOString();
    saved.credential_version = "old-credential-version";
    expect(await verifyAuroraSession("a".repeat(64))).toBeNull();
  });
  it("aplica el límite de intentos en la base de datos y falla cerrado", async () => {
    expect(await takeAuroraLoginAttempt("ip:127.0.0.1")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("aurora_take_login_attempt", expect.objectContaining({ max_attempts: 15, window_seconds: 900 }));
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await takeAuroraLoginAttempt("ip:127.0.0.1")).toBe(false);
    rpc.mockResolvedValue({ data: false, error: { code: "unavailable" } } as never);
    await expect(takeAuroraLoginAttempt("ip:127.0.0.1")).rejects.toThrow();
  });
});
