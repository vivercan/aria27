import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ authorized: true, from: vi.fn(), insert: vi.fn(), update: vi.fn(), filters: [] as unknown[], conflict: false }));
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "aurora-test", verifyAuroraSession: async () => mocks.authorized ? { email: "Aurora",workspace_id:"90000000-0000-4000-8000-000000000001",account_id:null, name: "Aurora", role: "aurora" } : null }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ from: mocks.from }) }));
import { POST } from "../app/api/aurora/[resource]/route";
import { PATCH } from "../app/api/aurora/[resource]/[id]/route";
import { emptySocioeconomic } from "@/lib/aurora/socioeconomic";
const id = "10000000-0000-4000-8000-000000000001", candidateId = "20000000-0000-4000-8000-000000000002";
const oldTime = "2026-12-25T16:00:00Z";
const base = { candidate_id: candidateId, type: "socioeconomico", responsible: "Responsable sintético", consent_date: "2026-12-24", consent_reference: "SIM-AUT-01" };
const request = (body: unknown, method = "POST", origin = "https://aurora.jjcrm27.com") => new NextRequest("https://aurora.jjcrm27.com/api/aurora/evaluations", { method, headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const create = (body: unknown, origin?: string) => POST(request(body, "POST", origin), { params: Promise.resolve({ resource: "evaluations" }) });
const edit = (values: unknown, updated_at = oldTime) => PATCH(request({ values, updated_at }, "PATCH"), { params: Promise.resolve({ resource: "evaluations", id }) });
beforeEach(() => {
  vi.clearAllMocks(); mocks.authorized = true; mocks.filters = []; mocks.conflict = false;
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-26T16:00:00Z"));
  mocks.from.mockImplementation(() => {
    let values: Record<string, unknown> = {};
    const result = () => Promise.resolve({ data: mocks.conflict ? null : { id, ...values }, error: null });
    const query = { insert: (input: Record<string, unknown>) => { values = input; mocks.insert(input); return query; }, update: (input: Record<string, unknown>) => { values = input; mocks.update(input); return query; },
      select: () => query, eq: (key: string, value: unknown) => { mocks.filters.push([key, value]); return query; }, single: result, maybeSingle: result };
    return query;
  });
});
afterEach(() => vi.useRealTimers());
describe("API de cuestionario socioeconómico", () => {
  it("exige sesión y origen permitido antes de intentar persistencia", async () => {
    mocks.authorized = false;
    expect((await create(base)).status).toBe(401);
    mocks.authorized = true;
    expect((await create(base, "https://foreign.example.invalid")).status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("rechaza una verificación sin fuente y no guarda el documento incompleto como válido", async () => {
    const value = emptySocioeconomic(); value.sections.identity.status = "cotejado";
    const response = await create({ ...base, socioeconomic: value });
    expect(response.status).toBe(400); expect(mocks.insert).not.toHaveBeenCalled();
  });
  it("guarda el cuestionario como JSON y asigna el actor en servidor", async () => {
    const value = emptySocioeconomic(); value.purpose = "SIMULACIÓN · Captura inicial";
    const response = await create({ ...base, socioeconomic: value });
    expect(response.status).toBe(201); expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ socioeconomic: value, created_by: "Aurora", updated_by: "Aurora" }));
    expect((await response.json()).item.socioeconomic.purpose).toBe(value.purpose);
  });
  it("rechaza que un cliente asigne identidad de auditoría o un dictamen automático", async () => {
    expect((await create({ ...base, created_by: "another-person" })).status).toBe(400);
    expect((await create({ ...base, socioeconomic: { ...emptySocioeconomic(), hiring_score: 99 } })).status).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
  it("mantiene la protección de edición concurrente", async () => {
    mocks.conflict = true;
    expect((await edit({ ...base, socioeconomic: emptySocioeconomic() })).status).toBe(409);
    expect(mocks.filters).toContainEqual(["updated_at", oldTime]); expect(mocks.filters).toContainEqual(["id", id]);
  });
  it("una edición antigua que omite el campo no lo convierte en null", async () => {
    expect((await edit(base)).status).toBe(200);
    expect(Object.hasOwn(mocks.update.mock.calls[0][0], "socioeconomic")).toBe(false);
  });
  it("la retirada explícita sí envía null y se conserva el control de versión", async () => {
    expect((await edit({ ...base, socioeconomic: null })).status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ socioeconomic: null }));
    expect(mocks.filters).toContainEqual(["updated_at", oldTime]);
  });
  it("impide completar por API una captura con apartados pendientes", async () => {
    expect((await create({ ...base, status: "completado", completed_on: "2026-12-26", findings: "SIMULACIÓN", source_reference: "SIM-INF-01", socioeconomic: emptySocioeconomic() })).status).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
