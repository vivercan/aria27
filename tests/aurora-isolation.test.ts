import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
const state = vi.hoisted(() => ({ workspace: "90000000-0000-4000-8000-000000000001", role: "admin", individual: true, db: null as unknown, rows: {} as Record<string, Record<string, unknown>[]>, storage: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => state.db }));
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "aurora", verifyAuroraSession: async () => ({ email: "user@example.invalid", name: "Synthetic", role: state.role, workspace_id: state.workspace, account_id: state.individual ? "50000000-0000-4000-8000-000000000001" : null }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
import { GET, POST } from "../app/api/aurora/[resource]/route";
import { PATCH } from "../app/api/aurora/[resource]/[id]/route";
import { GET as document } from "../app/api/aurora/documents/route";
import { POST as dossier } from "../app/api/aurora/protocol/export/route";
import { permittedAuroraRequest, scopedAuroraDb } from "@/lib/aurora/scope";
const a = "90000000-0000-4000-8000-000000000001", b = "90000000-0000-4000-8000-000000000002";
const aid = "10000000-0000-4000-8000-000000000001", bid = "10000000-0000-4000-8000-000000000002";
const stamp = "2026-12-27T12:00:00Z";
function request(path: string, method = "GET", body?: unknown) {
  return new NextRequest("https://aurora.jjcrm27.com/api/aurora/" + path, { method, headers: { origin: "https://aurora.jjcrm27.com", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
beforeEach(() => {
  state.workspace = a; state.role = "admin"; state.individual = true; state.storage.mockReset();
  state.rows = {
    aurora_candidates: [{ id: aid, workspace_id: a, full_name: "Empresa A", updated_at: stamp }, { id: bid, workspace_id: b, full_name: "Empresa B", updated_at: stamp }],
    aurora_documents: [{ id: bid, workspace_id: b, name: "Private.txt", storage_path: "private-b", candidate_id: bid }], aurora_evaluations: [],
  };
  state.db = createClient("https://synthetic.supabase.co", "synthetic", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async (input, init) => {
    const url = new URL(String(input)), table = url.pathname.split("/").pop()!;
    if (url.pathname.includes("storage")) { state.storage(); return Response.json({ signedURL: "never" }); }
    const all = state.rows[table] || [], method = init?.method || "GET";
    let rows = all.filter(row => [...url.searchParams].every(([key, value]) => !value.startsWith("eq.") || String(row[key]) === value.slice(3)));
    if (method === "POST") { const value = JSON.parse(String(init?.body)); if(value.id&&all.some(r=>r.id===value.id))return Response.json({code:"23505"},{status:409}); rows = [{ id: "30000000-0000-4000-8000-000000000003", updated_at: stamp, ...value }]; state.rows[table] = [...all, ...rows]; }
    if (method === "PATCH") { const value = JSON.parse(String(init?.body)); for (const row of rows) Object.assign(row, value); }
    const singular = new Headers(init?.headers).get("accept")?.includes("vnd.pgrst.object");
    if (singular && rows.length !== 1) return Response.json({ code: "PGRST116", details: `The result contains ${rows.length} rows`, message: "JSON object requested" }, { status: 406 });
    return Response.json(singular ? rows[0] : rows, { status: method === "POST" ? 201 : 200, headers: { "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` } });
  } } });
});
describe("Company isolation through real Supabase request serialization", () => {
  it("does not accept a workspace supplied in a list query", async () => {
    const result = await GET(request("candidates?workspace_id=" + b), { params: Promise.resolve({ resource: "candidates" }) });
    expect((await result.json()).items.map((r: { id: string }) => r.id)).toEqual([aid]);
    state.workspace = b;
    const other = await GET(request("candidates"), { params: Promise.resolve({ resource: "candidates" }) });
    expect((await other.json()).items.map((r: { id: string }) => r.id)).toEqual([bid]);
  });
  it("assigns company and actor on the server and rejects injected company fields", async () => {
    const context = { params: Promise.resolve({ resource: "candidates" }) };
    expect((await POST(request("candidates", "POST", { full_name: "Synthetic", workspace_id: b }), context)).status).toBe(400);
    const response = await POST(request("candidates", "POST", { full_name: "Synthetic" }), context);
    expect(response.status).toBe(201);
    expect((await response.json()).item).toMatchObject({ workspace_id: a, created_by: "user@example.invalid" });
  });
  it("reuses a completed candidate capture after a retry without creating duplicates", async () => {
    const context={params:Promise.resolve({resource:"candidates"})};
    const create=()=>{const r=request("candidates","POST",{full_name:"Retry synthetic"});r.headers.set("X-Aurora-Request-Id","80000000-0000-4000-8000-000000000001");return POST(r,context);};
    expect((await create()).status).toBe(201);expect((await create()).status).toBe(200);
    expect(state.rows.aurora_candidates).toHaveLength(3);
    state.workspace=b;expect((await create()).status).toBe(409);expect(state.rows.aurora_candidates).toHaveLength(3);
  });
  it("cannot modify a known UUID from another company", async () => {
    const response = await PATCH(request("candidates/" + bid, "PATCH", { values: { full_name: "Changed" }, updated_at: stamp }), { params: Promise.resolve({ resource: "candidates", id: bid }) });
    expect(response.status).toBe(409); expect(state.rows.aurora_candidates[1].full_name).toBe("Empresa B");
  });
  it("does not sign the download of another company's file", async () => {
    expect((await document(request("documents?id=" + bid))).status).toBe(404); expect(state.storage).not.toHaveBeenCalled();
  });
  it("does not export another company's dossier", async () => {
    expect((await dossier(request("protocol/export", "POST", { candidate_id: bid, format: "pdf" }))).status).toBe(404);
  });
  it("allows a viewer to read but rejects writes before contacting the database", async () => {
    state.role = "viewer";
    expect((await GET(request("candidates"), { params: Promise.resolve({ resource: "candidates" }) })).status).toBe(200);
    expect((await POST(request("candidates", "POST", { full_name: "Forbidden" }), { params: Promise.resolve({ resource: "candidates" }) })).status).toBe(403);
    expect(state.rows.aurora_candidates).toHaveLength(2);
  });
  it("fails closed for unknown resources and invalid scopes", () => {
    const db = state.db as ReturnType<typeof createClient>;
    expect(() => scopedAuroraDb(db, "")).toThrow();
    expect(() => scopedAuroraDb(db, a).from("employees")).toThrow();
    expect(() => scopedAuroraDb(db, a).from("aurora_candidates").insert({ workspace_id: b, full_name: "wrong" })).toThrow();
  });
});
describe("Permission boundaries", () => {
  it.each(["/api/aurora/accounts", "/api/aurora/backup", "/api/aurora/settings", "/api/aurora/connections"])("editor cannot administer %s", path => {
    expect(permittedAuroraRequest("editor", "POST", path, true)).toBe(false);
  });
  it.each(["/api/aurora/attendance", "/api/aurora/faceid/events", "/api/aurora/passkeys/register", "/api/aurora/recovery"])("individual accounts cannot reach owner-bound integration %s", path => {
    expect(permittedAuroraRequest("admin", "POST", path, true)).toBe(false);
    expect(permittedAuroraRequest("aurora", "POST", path, false)).toBe(true);
  });
  it("allows viewer exports but denies unknown roles", () => {
    expect(permittedAuroraRequest("viewer", "POST", "/api/aurora/protocol/export", true)).toBe(true);
    expect(permittedAuroraRequest("unknown", "GET", "/api/aurora/candidates")).toBe(false);
  });
});
