import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "__Host-aurora_session", verifyAuroraSession: vi.fn(async () => null), takeAuroraLoginAttempt: vi.fn(async () => true), verifyAuroraPassword: vi.fn(async () => true), auroraSessionCookie: (v: string) => `__Host-aurora_session=${v}; Secure; HttpOnly`, createAuroraSession: vi.fn(async () => "new-session") }));
vi.mock("@/lib/aurora/recovery", () => ({ recoveryConfigured: vi.fn(() => true), takeRecoveryAttempt: vi.fn(async () => true), redeemRecovery: vi.fn(async () => "recover"), sendRecoveryLink: vi.fn() }));
vi.mock("@/lib/aurora/attendance-server", () => ({ auroraIntegration: vi.fn(async () => ({ tenant_id: "tenant" })) }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: vi.fn() }));
import { createAuroraSession } from "@/lib/aurora/access";
import { recoveryConfigured, redeemRecovery, sendRecoveryLink } from "@/lib/aurora/recovery";
import { POST } from "../app/api/aurora/recovery/route";
const origin = "https://aurora.jjcrm27.com";
const req = (body: unknown, site = origin) => new NextRequest(origin + "/api/aurora/recovery", { method: "POST", headers: { origin: site, "content-type": "application/json" }, body: JSON.stringify(body) });
beforeEach(() => { vi.clearAllMocks(); vi.mocked(recoveryConfigured).mockReturnValue(true); vi.mocked(redeemRecovery).mockResolvedValue("recover"); });
describe("Recuperación de Aurora", () => {
  it("solo acepta orígenes autorizados", async () => {
    expect((await POST(req({ action: "request" }, "https://other.example"))).status).toBe(403);
    expect(sendRecoveryLink).not.toHaveBeenCalled();
  });
  it("requiere sesión para cambiar el correo de recuperación", async () => {
    expect((await POST(req({ action: "configure", email: "qa@example.test", password: "test" }))).status).toBe(401);
  });
  it("no revela si está habilitada ni envía cuando está apagada", async () => {
    vi.mocked(recoveryConfigured).mockReturnValue(false);
    expect((await POST(req({ action: "request" }))).status).toBe(202);
    expect(sendRecoveryLink).not.toHaveBeenCalled();
  });
  it("no admite destinatario arbitrario en una solicitud pública", async () => {
    expect((await POST(req({ action: "request", email: "someone@example.test" }))).status).toBe(400);
  });
  it("no inicia sesión con token consumido o caducado", async () => {
    vi.mocked(redeemRecovery).mockResolvedValue(null);
    expect((await POST(req({ action: "redeem", token: "a".repeat(64) }))).status).toBe(400);
    expect(createAuroraSession).not.toHaveBeenCalled();
  });
  it("verificar correo no concede una sesión", async () => {
    vi.mocked(redeemRecovery).mockResolvedValue("verify_email");
    const r = await POST(req({ action: "redeem", token: "a".repeat(64) }));
    expect(r.status).toBe(200); expect(r.headers.get("set-cookie")).toBeNull(); expect(createAuroraSession).not.toHaveBeenCalled();
  });
  it("crea únicamente la sesión Aurora después de consumir el enlace", async () => {
    const r = await POST(req({ action: "redeem", token: "a".repeat(64) }));
    expect(r.status).toBe(200); expect(r.headers.get("set-cookie")).toContain("__Host-aurora_session=");
    expect(redeemRecovery).toHaveBeenCalledWith("a".repeat(64));
    expect(createAuroraSession).toHaveBeenCalledTimes(1);
  });
});
