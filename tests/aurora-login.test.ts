import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("@/lib/aurora/access", () => ({
  AURORA_SESSION_COOKIE: "__Host-aurora_session",
  auroraAccessConfigured: vi.fn(() => true),
  auroraSessionCookie: (token: string, clear: boolean) => `__Host-aurora_session=${clear ? "" : token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${clear ? 0 : 28800}`,
  createAuroraSession: vi.fn(async () => "a".repeat(64)),
  revokeAuroraSession: vi.fn(async () => {}),
  takeAuroraLoginAttempt: vi.fn(async () => true),
  verifyAuroraPassword: vi.fn(async () => true),
  verifyAuroraSession: vi.fn(async () => null),
  verifyAuroraAccount: vi.fn(async () => null),
}));
import { createAuroraSession, revokeAuroraSession, takeAuroraLoginAttempt, verifyAuroraPassword } from "@/lib/aurora/access";
import { POST, DELETE } from "../app/api/aurora/auth/route";
const req = (data: unknown = { username: "Aurora", password: "test-input" }, origin = "https://aurora.jjcrm27.com") => new NextRequest("https://aurora.jjcrm27.com/api/aurora/auth", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(data) });
beforeEach(() => { vi.clearAllMocks(); vi.mocked(takeAuroraLoginAttempt).mockResolvedValue(true); vi.mocked(verifyAuroraPassword).mockResolvedValue(true); });
describe("Inicio y cierre de sesión de Aurora", () => {
  it("emite exclusivamente la cookie de Aurora y no devuelve el token en JSON", async () => {
    const response = await POST(req());
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("__Host-aurora_session=");
    expect(response.headers.get("set-cookie")).not.toContain("__Host-aria_session");
    expect(await response.json()).toEqual({ ok: true, redirect: "/aurora-rh" });
  });
  it("rechaza una contraseña incorrecta sin crear sesión", async () => {
    vi.mocked(verifyAuroraPassword).mockResolvedValue(false);
    expect((await POST(req())).status).toBe(401);
    expect(createAuroraSession).not.toHaveBeenCalled();
  });
  it("rechaza otro usuario y no acepta roles enviados por el navegador", async () => {
    expect((await POST(req({ username: "admin", password: "test-input" }))).status).toBe(401);
    expect((await POST(req({ username: "Aurora", password: "test-input", role: "admin" }))).status).toBe(400);
    expect(createAuroraSession).not.toHaveBeenCalled();
  });
  it("rechaza orígenes externos antes de verificar credenciales", async () => {
    expect((await POST(req(undefined, "https://untrusted.example"))).status).toBe(403);
    expect(verifyAuroraPassword).not.toHaveBeenCalled();
  });
  it("detiene el inicio de sesión cuando se alcanza el límite de intentos", async () => {
    vi.mocked(takeAuroraLoginAttempt).mockResolvedValue(false);
    expect((await POST(req())).status).toBe(429);
    expect(createAuroraSession).not.toHaveBeenCalled();
  });
  it("revoca únicamente la sesión Aurora al salir", async () => {
    const response = await DELETE(new NextRequest("https://aurora.jjcrm27.com/api/aurora/auth", { method: "DELETE", headers: { origin: "https://aurora.jjcrm27.com", cookie: "__Host-aurora_session=" + "b".repeat(64) + "; __Host-aria_session=unrelated" } }));
    expect(response.status).toBe(200);
    expect(revokeAuroraSession).toHaveBeenCalledWith("b".repeat(64));
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});
