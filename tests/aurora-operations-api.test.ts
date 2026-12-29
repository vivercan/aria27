import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ authorized: true, role: "editor", account: "20000000-0000-4000-8000-000000000001", from: vi.fn(), rpc: vi.fn(), rows: {} as Record<string, unknown>, filters: [] as unknown[][], writes: [] as unknown[][], rpcData: {} as unknown }));
const workspace = "90000000-0000-4000-8000-000000000001", id = "10000000-0000-4000-8000-000000000001";
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "aurora", verifyAuroraSession: async () => mocks.authorized ? { email: "synthetic@example.invalid", name: "Synthetic", role: mocks.role, workspace_id: "90000000-0000-4000-8000-000000000001", account_id: mocks.account } : null }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ from: mocks.from, rpc: mocks.rpc }) }));
import { GET as getOperations, POST as saveOperation } from "../app/api/aurora/operations/route";
import { GET as getDraft, POST as saveDraft } from "../app/api/aurora/drafts/route";
import { GET as duplicates } from "../app/api/aurora/duplicates/route";
import { GET as getRecord, POST as saveRecord } from "../app/api/aurora/[resource]/route";
const req = (path: string, method = "GET", body?: unknown, origin = "https://aurora.jjcrm27.com", headers = {}) => new NextRequest("https://aurora.jjcrm27.com/api/aurora/" + path, { method, headers: { origin, "content-type": "application/json", ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
beforeEach(() => {
  vi.restoreAllMocks(); vi.clearAllMocks(); mocks.authorized = true; mocks.role = "editor"; mocks.filters = []; mocks.writes = []; mocks.rows = {}; mocks.rpcData = {};
  mocks.from.mockImplementation((table: string) => {
    const result = () => Promise.resolve({ data: mocks.rows[table] ?? null, error: null, count: Array.isArray(mocks.rows[table]) ? (mocks.rows[table] as unknown[]).length : 0 });
    const query = { select: () => query, eq: (column: string, value: unknown) => { mocks.filters.push([table, column, value]); return query; },
      insert: (values: unknown) => { mocks.writes.push([table, "insert", values]); return query; }, update: (values: unknown) => { mocks.writes.push([table, "update", values]); return query; },
      order: () => query, limit: () => query, gte: () => query, lt: () => query, range: () => query,
      maybeSingle: result, single: result, then: (resolve: (value: unknown) => unknown) => result().then(resolve) };
    return query;
  });
  mocks.rpc.mockImplementation(() => { const value = { data: mocks.rpcData, error: null, count: 0 }; return { abortSignal: () => Promise.resolve(value), limit: async () => value, then: (resolve: (v: unknown) => unknown) => Promise.resolve(value).then(resolve) }; });
});
describe("RH API authentication, isolation and actor ownership", () => {
  it("rejects unauthenticated requests and foreign write origins before DB access", async () => {
    mocks.authorized = false;
    expect((await getOperations(req("operations"))).status).toBe(401);
    expect((await duplicates(req("duplicates?email=a@example.invalid"))).status).toBe(401);
    mocks.authorized = true;
    expect((await saveDraft(req("drafts", "POST", {}, "https://foreign.invalid"))).status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("rejects viewer mutations, including private drafts and internal agenda", async () => {
    mocks.role = "viewer";
    expect((await saveDraft(req("drafts", "POST", {}))).status).toBe(403);
    expect((await saveOperation(req("operations", "POST", {}))).status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("always filters private draft reads by session company and principal", async () => {
    expect((await getDraft(req("drafts?resource=candidates"))).status).toBe(200);
    expect(mocks.filters).toContainEqual(["aurora_drafts", "workspace_id", workspace]);
    expect(mocks.filters).toContainEqual(["aurora_drafts", "principal_key", "account:" + mocks.account]);
    expect(mocks.filters).toContainEqual(["aurora_drafts", "draft_key", "candidates:new"]);
  });
  it("does not accept actor/scope injection and checks edited record ownership", async () => {
    const body = { action: "save", resource: "candidates", record_id: null, record_version: null, request_id: id, revision: 0, payload: { full_name: "Synthetic" } };
    for (const extra of [{ principal_key: "other" }, { workspace_id: id }, { payload: { created_by: "other" } }]) expect((await saveDraft(req("drafts", "POST", { ...body, ...extra }))).status).toBe(400);
    expect((await saveDraft(req("drafts", "POST", { ...body, record_id: id }))).status).toBe(404);
    expect(mocks.filters).toContainEqual(["aurora_candidates", "workspace_id", workspace]);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("sends only server-derived owner/company to atomic draft save", async () => {
    const body = { action: "save", resource: "candidates", record_id: null, record_version: null, request_id: id, revision: 0, payload: { full_name: "" } };
    expect((await saveDraft(req("drafts", "POST", body))).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("aurora_save_draft", expect.objectContaining({ p_workspace: workspace, p_principal: "account:" + mocks.account, p_revision: 0, p_request: id }));
  });
  it("returns a private 409 for domain draft conflicts without replaying the write", async () => {
    const body = { action: "save", resource: "candidates", record_id: null, record_version: null, request_id: id, revision: 0, payload: { full_name: "Synthetic" } };
    for (const code of ["PT409", "40001"]) {
      mocks.rpc.mockReturnValueOnce({ abortSignal: async () => ({ data: null, error: { code } }) });
      const response = await saveDraft(req("drafts", "POST", body));
      expect(response.status).toBe(409);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect((await response.json()).error).toContain("otra ventana");
    }
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(mocks.writes).toEqual([]);
  });
  it("bounds the RPC and never reports an unconfirmed draft as saved", async () => {
    const body = { action: "save", resource: "candidates", record_id: null, record_version: null, request_id: id, revision: 0, payload: { full_name: "Synthetic" } };
    const deadline = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    const response = await saveDraft(req("drafts", "POST", body));
    expect(deadline).toHaveBeenCalledWith(12_000);
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain("comprobar");
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it("contains an RPC transport failure and asks for read-back", async () => {
    mocks.rpc.mockReturnValueOnce({ abortSignal: async () => { throw new Error("synthetic network interruption"); } });
    const response = await saveDraft(req("drafts", "POST", { action: "save", resource: "candidates", record_id: null, record_version: null, request_id: id, revision: 0, payload: {} }));
    expect(response.status).toBe(503);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it("normalizes duplicate contacts and never performs a write", async () => {
    mocks.rpcData = [{ id, full_name: "Synthetic" }];
    const response = await duplicates(req("duplicates?" + new URLSearchParams({ email: " Same@Example.invalid ", phone: "(55) 1234-5678", exclude: id })));
    expect(response.status).toBe(200); expect(mocks.rpc).toHaveBeenCalledWith("aurora_candidate_duplicates", { p_workspace: workspace, p_email: "same@example.invalid", p_phone: "5512345678", p_exclude: id });
    expect(mocks.writes).toEqual([]);
  });
  it("protects optimistic updates and rejects inactive/cross-company assignees", async () => {
    const body = { action: "candidate", id, updated_at: "2026-12-27T12:00:00Z", values: { stage: "entrevista", assigned_account_id: mocks.account, follow_up_on: null, vacancy_id: null } };
    expect((await saveOperation(req("operations", "POST", body))).status).toBe(400);
    expect(mocks.filters).toContainEqual(["aurora_accounts", "workspace_id", workspace]); expect(mocks.writes).toEqual([]);
    expect((await saveOperation(req("operations", "POST", { ...body, values: { ...body.values, assigned_account_id: null } }))).status).toBe(409);
    expect(mocks.filters).toContainEqual(["aurora_candidates", "updated_at", body.updated_at]);
    expect(mocks.writes[0]).toEqual(["aurora_candidates", "update", expect.objectContaining({ workspace_id: workspace, updated_by: "synthetic@example.invalid" })]);
  });
  it("uses the Mexico day and exactly seven calendar days for attention at midnight", async () => {
    vi.useFakeTimers();
    try {
      mocks.rpcData = [];
      for (const [instant, today, until] of [
        ["2026-12-28T05:59:59Z", "2026-12-27", "2027-01-03"],
        ["2026-12-28T06:00:00Z", "2026-12-28", "2027-01-04"],
      ]) {
        vi.setSystemTime(new Date(instant));
        const response = await getOperations(req("operations"));
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ today, until, items: [] });
        expect(mocks.rpc).toHaveBeenLastCalledWith("aurora_operations_attention", { p_workspace: workspace, p_today: today, p_until: until }, { count: "exact" });
      }
    } finally { vi.useRealTimers(); }
  });
  it("validates a vacancy assignee before saving and returns its persisted responsibility", async () => {
    const body = { action: "vacancy", id, updated_at: "2026-12-27T12:00:00Z", values: { assigned_account_id: mocks.account, document_checklist: ["CV", "Autorización"] } };
    expect((await saveOperation(req("operations", "POST", body))).status).toBe(400);
    expect(mocks.writes).toEqual([]);
    expect(mocks.filters).toContainEqual(["aurora_accounts", "workspace_id", workspace]);
    expect(mocks.filters).toContainEqual(["aurora_accounts", "active", true]);
    mocks.rows.aurora_accounts = { id: mocks.account };
    mocks.rows.aurora_vacancies = { id, ...body.values, updated_at: "2026-12-27T12:01:00Z" };
    const saved = await saveOperation(req("operations", "POST", body));
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ item: { id, ...body.values } });
    expect(mocks.writes).toEqual([["aurora_vacancies", "update", expect.objectContaining({ ...body.values, workspace_id: workspace, updated_by: "synthetic@example.invalid" })]]);
    expect(mocks.filters).toContainEqual(["aurora_vacancies", "workspace_id", workspace]);
    expect(mocks.filters).toContainEqual(["aurora_vacancies", "updated_at", body.updated_at]);
  });
  it("retrieves uncertain write status only within the session company", async () => {
    mocks.rows.aurora_people = { id, full_name: "Synthetic" };
    const response = await getRecord(req("people?id=" + id), { params: Promise.resolve({ resource: "people" }) });
    expect(response.status).toBe(200); expect(mocks.filters).toContainEqual(["aurora_people", "workspace_id", workspace]); expect(mocks.filters).toContainEqual(["aurora_people", "id", id]);
  });
  it("accepts stable request UUIDs for every primary resource, not only CV candidates", async () => {
    mocks.rows.aurora_people = { id, full_name: "Synthetic", position: "Synthetic" };
    const response = await saveRecord(req("people", "POST", { full_name: "Synthetic", position: "Synthetic" }, undefined, { "X-Aurora-Request-Id": id }), { params: Promise.resolve({ resource: "people" }) });
    expect(response.status).toBe(201); expect(mocks.writes[0]).toEqual(["aurora_people", "insert", expect.objectContaining({ id, workspace_id: workspace, created_by: "synthetic@example.invalid" })]);
  });
});
