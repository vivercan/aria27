import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { unzipSync, strFromU8 } from "fflate";
import { createHash } from "node:crypto";
const state = vi.hoisted(() => ({ authorized: true, role: "viewer", from: vi.fn(), storage: vi.fn(), pdf: vi.fn(), word: vi.fn(), dossier: vi.fn(), filters: [] as unknown[][], files: [] as Record<string, unknown>[], bytes: new Uint8Array([37,80,68,70,45,49,46,55]) }));
const workspace = "90000000-0000-4000-8000-000000000001", candidate = "10000000-0000-4000-8000-000000000001", doc = "20000000-0000-4000-8000-000000000001";
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "aurora", verifyAuroraSession: async () => state.authorized ? { email: "synthetic@example.invalid", name: "Synthetic", role: state.role, workspace_id: "90000000-0000-4000-8000-000000000001", account_id: null } : null }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ from: state.from, storage: { from: () => ({ download: state.storage }) } }) }));
vi.mock("@/lib/aurora/dossier-server", () => ({ loadDossier: state.dossier }));
vi.mock("@/lib/aurora/export-document", () => ({ exportPdf: state.pdf, exportWord: state.word }));
import { POST } from "../app/api/aurora/dossier/archive/route";
const request = (extra = {}) => new NextRequest("https://aurora.jjcrm27.com/api/aurora/dossier/archive", { method: "POST", headers: { origin: "https://aurora.jjcrm27.com", "content-type": "application/json" }, body: JSON.stringify({ candidate_id: candidate, ...extra }) });
beforeEach(() => {
  vi.clearAllMocks(); state.authorized = true; state.role = "viewer"; state.filters = [];
  state.files = [{ id: doc, name: "../../Original.pdf", storage_path: `documents/${workspace}/${doc}.pdf`, size_bytes: state.bytes.length, content_sha256: createHash("sha256").update(state.bytes).digest("hex"), candidate_id: candidate, evaluation_id: null, supersedes_id: null }];
  state.dossier.mockResolvedValue({ error: null, data: { candidate: { id: candidate, full_name: "Synthetic", notes: "PRIVATE INTERNAL NOTE" }, evaluations: [], documents: [{ ...state.files[0], mime_type: "application/pdf" }], counts: { evaluations: 0, documents: 1 } } });
  state.storage.mockResolvedValue({ error: null, data: new Blob([state.bytes]) }); state.pdf.mockResolvedValue(state.bytes);state.word.mockResolvedValue(new Uint8Array([80,75,3,4]));
  state.from.mockImplementation((table: string) => { const q = { select: () => q, eq: (key: string, value: unknown) => { state.filters.push([table, key, value]); return q; }, in: (key: string, value: unknown) => { state.filters.push([table, key, value]); return q; }, then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: state.files, error: null }).then(resolve) }; return q; });
});
describe("Authorized ZIP dossier with originals", () => {
  it("requires session and accepts only the selected candidate", async () => {
    state.authorized = false; expect((await POST(request())).status).toBe(401);
    state.authorized = true; expect((await POST(request({ workspace_id: workspace }))).status).toBe(400); expect(state.storage).not.toHaveBeenCalled();
  });
  it("allows viewers to export scoped originals, index and report without third-party sends", async () => {
    const response = await POST(request()); expect(response.status).toBe(200); expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const archive = unzipSync(new Uint8Array(await response.arrayBuffer()));
    expect(Object.keys(archive)).toEqual(expect.arrayContaining(["informe.pdf", "indice.csv", "LEEME.txt"]));
    const original = Object.keys(archive).find(n => n.startsWith("originales/"))!;
    expect(original).not.toContain(".."); expect(archive[original]).toEqual(state.bytes);
    expect(strFromU8(archive["indice.csv"])).toContain(state.files[0].content_sha256);
    expect(state.pdf.mock.calls[0][0].body).not.toContain("PRIVATE INTERNAL NOTE");
    expect(state.filters).toContainEqual(["aurora_documents", "workspace_id", workspace]); expect(state.filters).toContainEqual(["aurora_documents", "id", [doc]]);
  });
  it("keeps characters in a Word report when the PDF font cannot represent them", async () => {
    state.pdf.mockRejectedValueOnce(new Error("Descarga Word para conservar símbolos"));
    const response=await POST(request()); expect(response.status).toBe(200);
    const archive=unzipSync(new Uint8Array(await response.arrayBuffer()));expect(archive["informe.docx"]).toEqual(new Uint8Array([80,75,3,4]));expect(archive["informe.pdf"]).toBeUndefined();expect(state.word).toHaveBeenCalledTimes(1);
  });
  it("refuses altered hashes, unavailable bytes and foreign storage paths", async () => {
    state.files[0].content_sha256 = "0".repeat(64); expect((await POST(request())).status).toBe(422);
    state.files[0].storage_path = `documents/foreign/${doc}.pdf`; state.storage.mockClear(); expect((await POST(request())).status).toBe(422); expect(state.storage).not.toHaveBeenCalled();
    state.files[0].storage_path = `documents/${workspace}/${doc}.pdf`; state.storage.mockResolvedValue({ error: {}, data: null }); expect((await POST(request())).status).toBe(422);
  });
  it("refuses an incomplete or oversized dossier before fetching originals", async () => {
    const data = (await state.dossier()).data;
    state.dossier.mockResolvedValue({ data: { ...data, counts: { evaluations: 201, documents: 1 } }, error: null });
    expect((await POST(request())).status).toBe(409);
    const docs = Array.from({ length: 51 }, () => data.documents[0]);
    state.dossier.mockResolvedValue({ data: { ...data, documents: docs, counts: { evaluations: 0, documents: 51 } }, error: null });
    expect((await POST(request())).status).toBe(413); expect(state.storage).not.toHaveBeenCalled();
  });
});
