import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import event from "./fixtures/aurora-reader-event.json";
import { readerAdapters, readerEventSchema, verifyReaderSignature, boundedReaderBody } from "@/lib/aurora/reader-adapters";
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ rpc }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => ({ allowed: true }) }));
import { POST } from "../app/api/aurora/readers/[id]/events/route";
const secret = "c".repeat(64); // Synthetic fixture, never a production key.
const id = "22222222-2222-4222-8222-222222222222";
const raw = JSON.stringify(event);
const sign = (body: string, ts: string) => "v1=" + createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
function request(body = raw, signature?: string) {
  const ts = String(Math.floor(Date.now() / 1000));
  return new NextRequest(`https://aurora.jjcrm27.com/api/aurora/readers/${id}/events`, { method: "POST", headers: { "content-type": "application/json", "x-aurora-timestamp": ts, "x-aurora-signature": signature || sign(body, ts) }, body });
}
beforeEach(() => { vi.clearAllMocks(); rpc.mockImplementation(async (name: string) => name === "aurora_reader_key" ? { data: [{ secret, enabled: true, test_mode: true }], error: null } : { data: "accepted_test", error: null }); });
describe("Contrato del lector", () => {
  it("normaliza el formato canónico y rechaza imágenes, huellas y campos extra", () => {
    expect(readerAdapters.generic.normalize(event)).toEqual(event);
    expect(readerEventSchema.safeParse({ ...event, fingerprint: "private" }).success).toBe(false);
    expect(readerEventSchema.safeParse({ ...event, occurred_at: "2026-12-21T08:00:00" }).success).toBe(false);
  });
  it.each(["zkteco", "hikvision", "suprema", "anviz"] as const)("no simula compatibilidad nativa de %s", vendor => {
    expect(readerAdapters[vendor].nativeVerified).toBe(false);
    expect(() => readerAdapters[vendor].normalize(event)).toThrow("falta verificar");
  });
  it("autentica cuerpo exacto, fecha reciente y firma completa", () => {
    const ts = "1797858000", now = Number(ts) * 1000;
    expect(verifyReaderSignature(raw, ts, sign(raw, ts), secret, now)).toBe(true);
    expect(verifyReaderSignature(raw + " ", ts, sign(raw, ts), secret, now)).toBe(false);
    expect(verifyReaderSignature(raw, ts, "v1=00", secret, now)).toBe(false);
    expect(verifyReaderSignature(raw, ts, sign(raw, ts), secret, now + 300001)).toBe(false);
    expect(verifyReaderSignature(raw, ts, sign(raw, ts), secret, now - 300001)).toBe(false);
  });
  it("limita el tamaño aunque no haya Content-Length", async () => {
    await expect(boundedReaderBody(new Request("https://test.example", { method: "POST", body: "x".repeat(9000) }))).rejects.toThrow("large");
  });
});
describe("Webhook firmado", () => {
  const context = { params: Promise.resolve({ id }) };
  it("recibe un evento de prueba sin escribir jornadas", async () => {
    const result = await POST(request(), context);
    expect(result.status).toBe(202);
    expect(await result.json()).toEqual({ status: "accepted_test", test_mode: true, attendance_written: false });
    expect(rpc).toHaveBeenCalledWith("aurora_receive_reader", expect.objectContaining({ p_reader: id, p_event: event }));
  });
  it("rechaza firma inválida antes de guardar", async () => {
    expect((await POST(request(raw, "v1=" + "0".repeat(64)), context)).status).toBe(401);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("rechaza equipo desactivado", async () => {
    rpc.mockResolvedValue({ data: [{ secret, enabled: false, test_mode: true }], error: null });
    expect((await POST(request(), context)).status).toBe(403);
  });
  it("devuelve duplicado idempotente y conflicto de contenido sin otro alta", async () => {
    rpc.mockImplementation(async (name: string) => name === "aurora_reader_key" ? { data: [{ secret, enabled: true, test_mode: true }] } : { data: "duplicate" });
    expect((await POST(request(), context)).status).toBe(200);
    rpc.mockImplementation(async (name: string) => name === "aurora_reader_key" ? { data: [{ secret, enabled: true, test_mode: true }] } : { data: "conflict" });
    expect((await POST(request(), context)).status).toBe(409);
  });
  it("rechaza un payload firmado que contenga fotografía", async () => {
    expect((await POST(request(JSON.stringify({ ...event, photo: "not-allowed" })), context)).status).toBe(400);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
