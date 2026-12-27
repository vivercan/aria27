import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ record: {} as Record<string, unknown>, send: vi.fn(), get: vi.fn(), paused: false, version: 0 }));
vi.mock("@/lib/aurora/server", () => ({ requireAurora: vi.fn(async () => ({ ok: true, email: "Aurora", workspace_id:"90000000-0000-4000-8000-000000000001", account_id:null })), json: (body: unknown, status = 200) => Response.json(body, { status }), dbError: () => Response.json({ error: "db" }, { status: 500 }) }));
vi.mock("@/lib/aurora/mail-server", () => ({
  mailConnection: () => ({ configured: true, paused: mocks.paused, from: "Aurora RH <sender@example.invalid>" }),
  auroraMailer: () => ({ emails: { send: mocks.send, get: mocks.get } }),
  loadMailSelection: vi.fn(async () => ({ docs: [], evaluations: [] })),
}));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ from: () => {
  let patch: Record<string, unknown> | undefined; const filters: [string, unknown][] = [];
  const query = { select: () => query, eq: (k: string, v: unknown) => { filters.push([k, v]); return query; }, update: (v: Record<string, unknown>) => { patch = v; return query; }, maybeSingle: async () => {
    if (!filters.every(([k, v]) => mocks.record[k] === v)) return { data: null, error: null };
    if (patch) mocks.record = { ...mocks.record, ...patch, updated_at: `2026-12-20T12:00:${String(++mocks.version).padStart(2, "0")}Z` };
    return { data: { ...mocks.record }, error: null };
  } }; return query;
} }) }));
import { POST } from "../app/api/aurora/communications/[id]/route";
const id = "10000000-0000-4000-8000-000000000001", version = "2026-12-20T12:00:00Z";
const payload = { action: "send", recipient: "candidate@example.invalid", updated_at: version, reviewed: true };
const request = (body: unknown = payload) => new NextRequest(`https://aurora.jjcrm27.com/api/aurora/communications/${id}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const context = { params: Promise.resolve({ id }) };
beforeEach(() => {
  vi.clearAllMocks(); mocks.paused = false; mocks.version = 0;
  mocks.record = { workspace_id:"90000000-0000-4000-8000-000000000001", id, candidate_id: id, status: "draft", updated_at: version, recipient: "candidate@example.invalid", reply_to: "rh@example.invalid", from_address: "Aurora RH <sender@example.invalid>", document_ids: [], attachments: [], subject: "Expediente autorizado", final_text: "Contenido revisado" };
  mocks.send.mockResolvedValue({ data: { id: "provider-id" }, error: null });
  mocks.get.mockResolvedValue({ data: { last_event: "delivered" }, error: null });
});
describe("Envío revisado de expedientes sin correo real", () => {
  it("respeta el destinatario, contenido y respuesta, con clave de idempotencia", async () => {
    expect((await POST(request(), context)).status).toBe(200);
    expect(mocks.send).toHaveBeenCalledWith({ from: mocks.record.from_address, to: [payload.recipient], replyTo: "rh@example.invalid", subject: "Expediente autorizado", text: "Contenido revisado" }, { idempotencyKey: `aurora/${id}` });
    expect(mocks.record.status).toBe("accepted"); expect(mocks.record.provider_id).toBe("provider-id");
  });
  it("dos clics concurrentes solo contactan una vez al proveedor", async () => {
    const results = await Promise.all([POST(request(), context), POST(request(), context)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]); expect(mocks.send).toHaveBeenCalledTimes(1);
    expect((await POST(request(), context)).status).toBe(409); expect(mocks.send).toHaveBeenCalledTimes(1);
  });
  it("rechaza destinatario cambiado y revisión ausente antes del envío", async () => {
    expect((await POST(request({ ...payload, recipient: "other@example.invalid" }), context)).status).toBe(409);
    expect((await POST(request({ ...payload, reviewed: false }), context)).status).toBe(400);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("una respuesta incierta no permite un reenvío automático", async () => {
    mocks.send.mockRejectedValueOnce(new Error("timeout")); await POST(request(), context);
    expect(mocks.record.status).toBe("uncertain"); expect((await POST(request(), context)).status).toBe(409); expect(mocks.send).toHaveBeenCalledTimes(1);
  });
  it("no usa redirecciones de prueba ni envía sin correo para respuestas", async () => {
    mocks.paused = true; expect((await POST(request(), context)).status).toBe(503); mocks.paused = false;
    mocks.record.reply_to = ""; expect((await POST(request(), context)).status).toBe(400); expect(mocks.send).not.toHaveBeenCalled();
  });
  it("solo reporta entrega cuando el proveedor la confirma", async () => {
    await POST(request(), context); expect(mocks.record.status).toBe("accepted");
    expect((await POST(request({ action: "refresh" }), context)).status).toBe(200); expect(mocks.record.status).toBe("delivered"); expect(mocks.get).toHaveBeenCalledWith("provider-id");
  });
});
