import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const state = vi.hoisted(() => ({ role: "admin", account: "10000000-0000-4000-8000-000000000001" as string | null, db: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => { state.db(); throw new Error("Unexpected database access"); } }));
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "aurora", verifyAuroraSession: async () => ({ email: "synthetic", name: "Synthetic", role: state.role, workspace_id: "90000000-0000-4000-8000-000000000001", account_id: state.account }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
import { GET, POST } from "../app/api/aurora/accounts/route";
import { POST as connection } from "../app/api/aurora/connections/route";
import { GET as backup } from "../app/api/aurora/backup/route";
const req = (path: string, method = "GET", body?: unknown) => new NextRequest("https://aurora.jjcrm27.com/api/aurora/" + path, { method, headers: { origin: "https://aurora.jjcrm27.com", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
beforeEach(() => { state.role = "admin"; state.account = "10000000-0000-4000-8000-000000000001"; state.db.mockClear(); });
describe("Administration permission boundaries", () => {
  it.each(["editor", "viewer"])("denies account listing, changes and data export to %s", async role => {
    state.role = role;
    expect((await GET(req("accounts"))).status).toBe(403);
    expect((await POST(req("accounts", "POST", { action: "workspace", name: "Wrong" }))).status).toBe(403);
    expect((await backup(req("backup"))).status).toBe(403);
    expect((await connection(req("connections", "POST", {}))).status).toBe(403);
    expect(state.db).not.toHaveBeenCalled();
  });
  it("rejects malformed invitation input before contacting storage", async () => {
    expect((await POST(req("accounts", "POST", { action: "invite", name: "Test", username: "aurora", role: "admin" }))).status).toBe(400);
    expect(state.db).not.toHaveBeenCalled();
  });
});
