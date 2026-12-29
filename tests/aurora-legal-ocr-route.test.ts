import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ verify: vi.fn(), execute: vi.fn(), client: vi.fn() }));
vi.mock("../src/lib/aurora/legal-ocr-identity", () => ({ verifyOcrIdentity: mocks.verify }));
vi.mock("../src/lib/aurora/legal-ocr-worker", () => ({ OCR_BODY_LIMIT: 3_750_000, executeOcrCommand: mocks.execute }));
vi.mock("../src/lib/aurora/legal-refresh-client", () => ({ createLegalRefreshClient: mocks.client }));
import { POST } from "../app/api/aurora/legal/ocr-worker/route";
const request = (headers: Record<string, string> = {}, body = "{}") => new NextRequest("https://example.invalid/api/aurora/legal/ocr-worker",
  { method: "POST", body, headers: { "content-type": "application/json", ...headers } });
describe("disabled-by-default OCR worker route", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.verify.mockResolvedValue({ runKey: "synthetic" }); mocks.execute.mockResolvedValue({ claimed: true }); });
  afterEach(() => { vi.unstubAllEnvs(); });
  it("does not create privileged clients while disabled", async () => {
    vi.stubEnv("AURORA_LEGAL_OCR_OIDC_ENABLED", "");
    expect((await POST(request({ authorization: "Bearer synthetic" }))).status).toBe(503);
    expect(mocks.client).not.toHaveBeenCalled(); expect(mocks.verify).not.toHaveBeenCalled();
  });
  it("rejects anonymous/user-cookie and invalid OIDC callers before database access", async () => {
    vi.stubEnv("AURORA_LEGAL_OCR_OIDC_ENABLED", "true");
    expect((await POST(request({ cookie: "user-session=synthetic" }))).status).toBe(401);
    mocks.verify.mockRejectedValue(new Error("secret-token-must-not-be-echoed"));
    const response = await POST(request({ authorization: "Bearer synthetic" }));
    expect(response.status).toBe(401); expect(await response.text()).not.toContain("secret-token");
    expect(mocks.client).not.toHaveBeenCalled();
  });
  it("rejects oversized and non-JSON requests", async () => {
    vi.stubEnv("AURORA_LEGAL_OCR_OIDC_ENABLED", "true");
    expect((await POST(request({ authorization: "Bearer synthetic", "content-length": "4000000" }))).status).toBe(413);
    expect((await POST(request({ authorization: "Bearer synthetic", "content-type": "text/plain" }))).status).toBe(415);
    expect(mocks.client).not.toHaveBeenCalled();
  });
  it("returns private no-store results after verified identity", async () => {
    vi.stubEnv("AURORA_LEGAL_OCR_OIDC_ENABLED", "true");
    const response = await POST(request({ authorization: "Bearer synthetic" }));
    expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.execute).toHaveBeenCalledOnce();
  });
});
