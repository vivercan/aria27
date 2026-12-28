import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createHash } from "node:crypto";
const state = vi.hoisted(() => ({ role: "editor", from: vi.fn(), upload: vi.fn(), download: vi.fn(), remove: vi.fn(), previous: null as Record<string, unknown> | null, receipt: null as Record<string, unknown> | null, ownCandidate: true, inserted: false, insertError: null as { code: string } | null, filters: [] as unknown[][] }));
const workspace = "90000000-0000-4000-8000-000000000001", candidate = "10000000-0000-4000-8000-000000000001", id = "20000000-0000-4000-8000-000000000001";
const content = "%PDF-1.7\nSynthetic original\n", sha = createHash("sha256").update(content).digest("hex");
const receipt = { id, name: "Synthetic.pdf", created_at: "2026-12-27T12:00:00Z", created_by: "synthetic@example.invalid", content_sha256: sha, candidate_id: candidate, person_id: null, evaluation_id: null, supersedes_id: null, expires_on: null, category: "CV" };
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "aurora", verifyAuroraSession: async () => ({ email: "synthetic@example.invalid", name: "Synthetic", role: state.role, workspace_id: "90000000-0000-4000-8000-000000000001", account_id: null }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ from: state.from, storage: { from: () => ({ upload: state.upload, download: state.download, remove: state.remove }) } }) }));
import { POST } from "../app/api/aurora/documents/route";
const request = () => { const body = new FormData(); body.set("file", new File([content], "Synthetic.pdf", { type: "application/pdf" })); body.set("candidate_id", candidate); body.set("category", "CV"); return new NextRequest("https://aurora.jjcrm27.com/api/aurora/documents", { method: "POST", headers: { origin: "https://aurora.jjcrm27.com", "X-Aurora-Request-Id": id }, body }); };
beforeEach(() => {
  vi.clearAllMocks(); state.role = "editor"; state.previous = null; state.receipt = { ...receipt }; state.ownCandidate = true; state.inserted = false; state.insertError = null; state.filters = [];
  state.upload.mockResolvedValue({ error: null }); state.download.mockResolvedValue({ data: new Blob([content]), error: null });
  state.from.mockImplementation((table: string) => {
    let writing = false;
    const result = async () => writing ? (state.inserted = true, { error: state.insertError, data: state.insertError ? null : state.receipt }) : ({ error: null, data: table === "aurora_documents" ? state.inserted ? state.receipt : state.previous : state.ownCandidate ? { id: candidate } : null });
    const query = { select: () => query, eq: (key: string, value: unknown) => { state.filters.push([table, key, value]); return query; }, insert: () => { writing = true; return query; }, single: result, maybeSingle: result };
    return query;
  });
});
describe("Original upload idempotency and ambiguous commit recovery", () => {
  it("denies viewers before uploads and verifies same-company dossier references", async () => {
    state.role = "viewer"; expect((await POST(request())).status).toBe(403); expect(state.upload).not.toHaveBeenCalled();
    state.role = "editor"; state.ownCandidate = false; expect((await POST(request())).status).toBe(404); expect(state.upload).not.toHaveBeenCalled();
    expect(state.filters).toContainEqual(["aurora_candidates", "workspace_id", workspace]);
  });
  it("returns the original receipt on an identical retry without another upload", async () => {
    state.previous = { ...receipt }; expect((await POST(request())).status).toBe(200); expect(state.upload).not.toHaveBeenCalled(); expect(state.inserted).toBe(false);
    state.previous = { ...receipt, content_sha256: "0".repeat(64) }; expect((await POST(request())).status).toBe(409); expect(state.upload).not.toHaveBeenCalled();
  });
  it("does not delete committed bytes after the database response is lost", async () => {
    state.insertError = { code: "timeout" };
    const result = await POST(request()); expect(result.status).toBe(200); expect(await result.json()).toMatchObject({ item: { id }, recovered: true }); expect(state.remove).not.toHaveBeenCalled();
  });
  it("retains unconfirmed bytes for safe retry and never invents a successful receipt", async () => {
    state.insertError = { code: "timeout" }; state.receipt = null;
    expect((await POST(request())).status).toBe(500); expect(state.remove).not.toHaveBeenCalled();
  });
  it("recovers a matching orphan upload and rejects mismatched bytes", async () => {
    state.upload.mockResolvedValue({ error: { code: "already_exists" } });
    expect((await POST(request())).status).toBe(201); expect(state.download).toHaveBeenCalledWith(`documents/${workspace}/${id}.pdf`);
    state.inserted = false; state.download.mockResolvedValue({ data: new Blob(["Different file"]), error: null });
    expect((await POST(request())).status).toBe(502); expect(state.inserted).toBe(false); expect(state.remove).not.toHaveBeenCalled();
  });
});
