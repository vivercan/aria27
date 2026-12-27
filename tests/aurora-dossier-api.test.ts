import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ authorized: true, from: vi.fn(), exportPdf: vi.fn(), exportWord: vi.fn(),
  rows: {} as Record<string, unknown>, counts: {} as Record<string, number>, error: false, filters: [] as unknown[] }));
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "aurora-session", verifyAuroraSession: async () => mocks.authorized ? { email: "test@example.invalid",workspace_id:"90000000-0000-4000-8000-000000000001",account_id:null, name: "Prueba", role: "editor" } : null }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ from: mocks.from }) }));
vi.mock("@/lib/aurora/mail-server", () => ({ mailConnection: () => ({ configured: false, paused: true, from: "" }) }));
vi.mock("@/lib/aurora/export-document", () => ({ exportPdf: mocks.exportPdf, exportWord: mocks.exportWord }));
import { POST as download } from "../app/api/aurora/protocol/export/route";
import { GET as protocol } from "../app/api/aurora/protocol/route";
const id = "10000000-0000-4000-8000-000000000001";
const studyId = "20000000-0000-4000-8000-000000000002";
const request = (patch: object = {}, origin = "https://aurora.jjcrm27.com") => new NextRequest("https://aurora.jjcrm27.com/api/aurora/protocol/export", {
  method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ candidate_id: id, format: "pdf", ...patch }),
});
beforeEach(() => {
  vi.clearAllMocks(); mocks.authorized = true; mocks.error = false; mocks.filters = [];
  mocks.rows = { aurora_candidates: { id, full_name: "Persona sintética", notes: "RESERVADO" }, aurora_evaluations: [], aurora_documents: [], aurora_communications: [] };
  mocks.counts = { aurora_evaluations: 0, aurora_documents: 0, aurora_communications: 0 };
  mocks.from.mockImplementation((table: string) => {
    const result = () => Promise.resolve({ data: mocks.rows[table], count: mocks.counts[table], error: mocks.error ? { code: "TEST" } : null });
    const query = { select: (columns: string) => { mocks.filters.push([table, "select", columns]); return query; },
      eq: (key: string, val: unknown) => { mocks.filters.push([table, key, val]); return query; },
      or: (filter: string) => { mocks.filters.push([table, "or", filter]); return query; },
      order: () => query, limit: () => query, maybeSingle: result, then: (resolve: (x: unknown) => unknown) => result().then(resolve) };
    return query;
  });
  mocks.exportPdf.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
  mocks.exportWord.mockResolvedValue(Buffer.from([80, 75, 3, 4]));
});
describe("API de expediente: autorización y exportación privada sin operaciones reales", () => {
  it("exige sesión y origen permitido antes de leer datos", async () => {
    mocks.authorized = false;
    expect((await download(request())).status).toBe(401);
    mocks.authorized = true;
    expect((await download(request({}, "https://foreign.example.invalid"))).status).toBe(403);
    expect((await download(request({}, ""))).status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled(); expect(mocks.exportPdf).not.toHaveBeenCalled();
  });
  it("rechaza IDs, formatos y texto suministrado para falsificar el informe", async () => {
    for (const patch of [{ candidate_id: "invalid" }, { format: "exe" }, { findings: "Resultado inventado" }]) expect((await download(request(patch))).status).toBe(400);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("devuelve 404 si el candidato no existe y 500 ante un fallo de lectura", async () => {
    mocks.rows.aurora_candidates = null; expect((await download(request())).status).toBe(404);
    mocks.error = true; expect((await download(request())).status).toBe(500);
    expect(mocks.exportPdf).not.toHaveBeenCalled();
  });
  it("bloquea un corte truncado y no entrega un PDF parcial", async () => {
    mocks.counts.aurora_evaluations = 201;
    expect((await download(request())).status).toBe(409);
    expect(mocks.exportPdf).not.toHaveBeenCalled();
  });
  it("entrega PDF y Word privados como borradores sin filtrar notas internas", async () => {
    for (const format of ["pdf", "docx"]) {
      const response = await download(request({ format }));
      expect(response.status).toBe(200); expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(response.headers.get("Vary")).toBe("Cookie"); expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Content-Disposition")).toBe(`attachment; filename="Expediente_Aurora_${id}.${format}"`);
    }
    const report = mocks.exportPdf.mock.calls[0][0];
    expect(report.draft).toBe(true); expect(report.body).toContain("No hay estudios activos");
    expect(report.body).not.toContain("RESERVADO"); expect(mocks.exportWord).toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalledWith("aurora_communications");
  });
  it("mantiene los filtros por candidato y sus estudios; nunca solicita rutas privadas de almacenamiento", async () => {
    mocks.rows.aurora_evaluations = [{ id: studyId, candidate_id: id, type: "socioeconomico", status: "pendiente" }];
    mocks.counts.aurora_evaluations = 1;
    expect((await download(request())).status).toBe(200);
    expect(mocks.filters).toContainEqual(["aurora_evaluations", "candidate_id", id]);
    expect(mocks.filters).toContainEqual(["aurora_documents", "or", `candidate_id.eq.${id},evaluation_id.in.(${studyId})`]);
    expect(mocks.filters).toContainEqual(["aurora_documents", "select", "id,name,size_bytes,mime_type,updated_at,candidate_id,evaluation_id"]);
  });
  it("conserva la respuesta del protocolo existente junto al conteo de comunicaciones", async () => {
    const result = await protocol(new NextRequest("https://aurora.jjcrm27.com/api/aurora/protocol?candidate_id=" + id));
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ candidate: { id }, evaluations: [], documents: [], communications: [],
      counts: { evaluations: 0, documents: 0, communications: 0 }, connection: { configured: false } });
  });
  it("conserva errores del exportador sin entregar bytes dañados", async () => {
    mocks.exportPdf.mockRejectedValueOnce(new Error("Descarga Word para conservar símbolos"));
    const result = await download(request());
    expect(result.status).toBe(422); expect(await result.json()).toMatchObject({ error: "Descarga Word para conservar símbolos" });
  });
});
