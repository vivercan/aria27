import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { NextRequest } from "next/server";
import { FACEID_IMAGE_BYTES, faceIDEvent } from "@/lib/aurora/faceid";
import { boundedFaceIDBody, normalizeFaceIDImage, probeFaceID, recognizedEmployee } from "@/lib/aurora/faceid-server";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), session: vi.fn(), password: vi.fn(), attempts: vi.fn(), provider: vi.fn(), enabled: true }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ rpc: mocks.rpc, from: mocks.from }) }));
vi.mock("@/lib/aurora/attendance-server", () => ({ auroraIntegration: async () => ({ tenant_id: "33333333-3333-4333-8333-333333333333" }) }));
vi.mock("@/lib/aurora/access", () => ({ AURORA_SESSION_COOKIE: "aurora", verifyAuroraSession: mocks.session, verifyAuroraPassword: mocks.password, takeAuroraLoginAttempt: mocks.attempts }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
import { GET as settingsGET, POST as settingsPOST } from "../app/api/aurora/faceid/route";
import { POST } from "../app/api/aurora/faceid/events/route";

// All identifiers, credentials and image bytes in this suite are synthetic.
const employee = "11111111-1111-4111-8111-111111111111", requestId = "22222222-2222-4222-8222-222222222222";
const secret = "44444444-4444-4444-8444-444444444444", imageId = "55555555-5555-4555-8555-555555555555";
const match = { result: [{ subjects: [{ subject: employee, similarity: 0.94 }] }] };
let photo: Buffer;
const checkin = { action: "checkin", request_id: requestId, location: { lat: 0, lng: 0, accuracy: 8 } };
const enrollment = { action: "enroll", request_id: requestId, employee_id: employee, password: "synthetic", consent_reference: "Folio de prueba", consent_date: "2026-01-01" };
function file(bytes = photo) { return new File([new Uint8Array(bytes)], "test.jpg", { type: "image/jpeg" }); }
function request(payload: unknown = checkin, origin = "https://aurora.jjcrm27.com") {
  const body = new FormData(); body.set("file", file()); body.set("payload", JSON.stringify(payload));
  return new NextRequest("https://aurora.jjcrm27.com/api/aurora/faceid/events", { method: "POST", headers: { origin }, body });
}
function configRequest(payload: unknown) { return new NextRequest("https://aurora.jjcrm27.com/api/aurora/faceid", {
  method: "POST", headers: { origin: "https://aurora.jjcrm27.com", "content-type": "application/json" }, body: JSON.stringify(payload),
}); }
function rpcResult(name: string) {
  if (name === "aurora_faceid_key") return { data: secret, error: null };
  if (name === "aurora_faceid_checkin") return { data: { ok: true, tipo: "ENTRADA" }, error: null };
  if (name === "aurora_reserve_faceid_enrollment") return { data: "reserved", error: null };
  return { data: null, error: null };
}
beforeAll(async () => { photo = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#28a480" } }).jpeg().toBuffer(); });
beforeEach(() => {
  vi.clearAllMocks(); mocks.enabled = true;
  mocks.session.mockResolvedValue({ email: "synthetic@test.example",workspace_id:"90000000-0000-4000-8000-000000000001",account_id:null, name: "QA", role: "aurora" });
  mocks.password.mockResolvedValue(true); mocks.attempts.mockResolvedValue(true);
  mocks.rpc.mockImplementation(async (name: string) => rpcResult(name));
  mocks.from.mockImplementation((table: string) => {
    const data = table === "aurora_faceid_settings" ? { enabled: mocks.enabled, secret_id: "private-vault-id", verified_at: null } : [];
    const chain = { select: () => chain, eq: () => chain, neq: () => chain, order: () => chain, update: () => chain,
      maybeSingle: async () => ({ data, error: null }), limit: async () => ({ data, error: null }),
      then: (resolve: (result: unknown) => void) => resolve({ data, error: null }) };
    return chain;
  });
  mocks.provider.mockImplementation(async (url: string) => new Response(JSON.stringify(url.includes("/subjects/") ? { subjects: [employee] } :
    url.includes("/faces?") ? { image_id: imageId, subject: employee } : match), { headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", mocks.provider);
});

describe("Límite y normalización de imágenes faciales", () => {
  it("limita un cuerpo sin Content-Length antes de decodificarlo", async () => {
    await expect(boundedFaceIDBody(new Request("https://example.test", { method: "POST", body: "x".repeat(100) }), 40)).rejects.toThrow("tamaño");
  });
  it("rechaza tamaños declarados excesivos y archivos falsos", async () => {
    await expect(boundedFaceIDBody(new Request("https://example.test", { method: "POST", headers: { "content-length": "9999" }, body: "x" }), 40)).rejects.toThrow();
    await expect(normalizeFaceIDImage(file(Buffer.from("not-an-image")))).rejects.toThrow("imagen no es válida");
    await expect(normalizeFaceIDImage(file(Buffer.alloc(FACEID_IMAGE_BYTES + 1)))).rejects.toThrow("hasta 2 MB");
  });
  it("elimina metadatos y comprueba el formato real", async () => {
    const source = await sharp(photo).withMetadata().jpeg().toBuffer();
    expect((await sharp(source).metadata()).exif).toBeDefined();
    const normalized = await normalizeFaceIDImage(file(source));
    expect((await sharp(normalized).metadata()).exif).toBeUndefined();
    await expect(normalizeFaceIDImage(new File([new Uint8Array(source)], "false.png", { type: "image/png" }))).rejects.toThrow();
  });
  it("no acepta fotos demasiado pequeñas", async () => {
    await expect(normalizeFaceIDImage(file(await sharp(photo).resize(100, 100).toBuffer()))).rejects.toThrow();
  });
});
describe("Selección de rostro y empleado", () => {
  it("conserva el umbral de 90 % y exige UUID de empleado", () => {
    expect(recognizedEmployee(match)).toBe(employee);
    expect(recognizedEmployee({ result: [{ subjects: [{ subject: employee, similarity: 0.90 }] }] })).toBe(employee);
    expect(() => recognizedEmployee({ result: [{ subjects: [{ subject: employee, similarity: 0.89 }] }] })).toThrow("confirmar");
    expect(() => recognizedEmployee({ result: [{ subjects: [{ subject: "persona", similarity: 0.99 }] }] })).toThrow("vinculado");
  });
  it("rechaza cero rostros, varios rostros y coincidencias ambiguas", () => {
    for (const payload of [{ result: [] }, { result: [match.result[0], match.result[0]] }, { result: [{ subjects: [] }] },
      { result: [{ subjects: [{ subject: employee, similarity: 0.95 }, { subject: requestId, similarity: 0.94 }] }] }]) {
      expect(() => recognizedEmployee(payload)).toThrow();
    }
  });
  it("impide que el cliente elija el empleado o envíe coordenadas parciales", () => {
    expect(faceIDEvent.safeParse({ ...checkin, employee_id: employee }).success).toBe(false);
    expect(faceIDEvent.safeParse({ ...checkin, location: { lat: 20 } }).success).toBe(false);
  });
});
describe("Servidor facial autenticado", () => {
  it("rechaza una sesión ausente antes de consultar datos o proveedor", async () => {
    mocks.session.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("rechaza otro origen aun con una sesión válida", async () => {
    expect((await POST(request(checkin, "https://foreign.example"))).status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("mantiene el servicio apagado hasta el corte explícito", async () => {
    mocks.enabled = false;
    expect((await POST(request())).status).toBe(409);
    expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("deriva el empleado del proveedor, preserva coordenadas cero y la solicitud", async () => {
    expect((await POST(request())).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("aurora_faceid_checkin", expect.objectContaining({ p_employee: employee, p_request: requestId, p_lat: 0, p_lng: 0 }));
    expect(mocks.provider).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/104\.248\.119\.60\.nip\.io\/api\/v1\/recognition\/recognize\?/),
      expect.objectContaining({ redirect: "error", cache: "no-store", headers: { "x-api-key": secret } }));
  });
  it("nunca devuelve claves, referencias de Vault ni respuestas crudas", async () => {
    const settings = await settingsGET(new NextRequest("https://aurora.jjcrm27.com/api/aurora/faceid"));
    expect(await settings.text()).not.toMatch(/private-vault-id|44444444/);
    mocks.provider.mockResolvedValue(new Response("private provider response " + secret, { status: 401 }));
    const response = await POST(request());
    expect(response.status).toBe(503); expect(await response.text()).not.toContain(secret);
    expect(mocks.rpc.mock.calls.some(c => c[0] === "aurora_faceid_checkin")).toBe(false);
  });
  it("no escribe una checada si hay dos personas en la imagen", async () => {
    mocks.provider.mockResolvedValue(new Response(JSON.stringify({ result: [match.result[0], match.result[0]] })));
    expect((await POST(request())).status).toBe(422);
    expect(mocks.rpc.mock.calls.some(c => c[0] === "aurora_faceid_checkin")).toBe(false);
  });
  it("guarda la clave solo después de verificar contraseña y conexión", async () => {
    expect((await settingsPOST(configRequest({ action: "configure", key: secret, password: "synthetic" }))).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("aurora_configure_faceid", expect.objectContaining({ p_key: secret }));
    mocks.password.mockResolvedValue(false); mocks.rpc.mockClear();
    expect((await settingsPOST(configRequest({ action: "configure", key: secret, password: "wrong" }))).status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("no activa con clave inválida ni acepta una URL de destino arbitraria", async () => {
    expect((await settingsPOST(configRequest({ action: "configure", key: secret, password: "synthetic", url: "https://foreign.example" }))).status).toBe(400);
    mocks.provider.mockRejectedValue(new Error("private details " + secret));
    expect((await settingsPOST(configRequest({ action: "enable", enabled: true, password: "synthetic" }))).status).toBe(503);
    expect(mocks.rpc.mock.calls.some(c => c[0] === "aurora_set_faceid_enabled")).toBe(false);
  });
  it("rechaza datos inválidos del proveedor sin exponerlos", async () => {
    mocks.provider.mockResolvedValue(new Response("not-json " + secret));
    await expect(probeFaceID(secret)).rejects.toThrow("confirmar la respuesta");
  });
});
describe("Altas faciales con consentimiento y conciliación", () => {
  it("exige contraseña antes de leer la conexión o transmitir la foto", async () => {
    mocks.password.mockResolvedValue(false);
    expect((await POST(request(enrollment))).status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled(); expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("requiere referencia y fecha real de consentimiento", async () => {
    expect((await POST(request({ ...enrollment, consent_reference: "" }))).status).toBe(400);
    expect((await POST(request({ ...enrollment, consent_date: "2099-01-01" }))).status).toBe(400);
    expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("reserva el envío y confirma el alta en ARIA después del proveedor", async () => {
    expect((await POST(request(enrollment))).status).toBe(201);
    expect(mocks.rpc.mock.calls.map(c => c[0])).toEqual(["aurora_faceid_key", "aurora_reserve_faceid_enrollment", "aurora_finish_faceid_enrollment"]);
    expect(mocks.rpc).toHaveBeenCalledWith("aurora_finish_faceid_enrollment", expect.objectContaining({ p_request: requestId, p_image: imageId }));
  });
  it.each(["processing", "uncertain", "completed"])("no repite una escritura de proveedor en estado %s", async state => {
    mocks.rpc.mockImplementation(async (name: string) => name === "aurora_reserve_faceid_enrollment" ? { data: state } : rpcResult(name));
    expect((await POST(request(enrollment))).status).toBe(state === "completed" ? 200 : 409);
    expect(mocks.provider.mock.calls.some(c => String(c[0]).includes("/faces?"))).toBe(false);
  });
  it("no anuncia éxito cuando la foto llegó pero falló el registro en ARIA", async () => {
    mocks.rpc.mockImplementation(async (name: string) => name === "aurora_finish_faceid_enrollment" ? { error: { code: "08006" } } : rpcResult(name));
    const response = await POST(request(enrollment));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual(expect.objectContaining({ request_id: requestId }));
    expect(mocks.from).toHaveBeenCalledWith("aurora_faceid_operations");
  });
});
