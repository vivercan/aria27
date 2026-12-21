import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const readerVendors = ["generic", "zkteco", "hikvision", "suprema", "anviz"] as const;
export type ReaderVendor = typeof readerVendors[number];
export const readerEventSchema = z.object({
  event_id: z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:-]+$/),
  employee_id: z.uuid(), occurred_at: z.iso.datetime({ offset: true }), type: z.enum(["entry", "exit"]),
}).strict();
export type ReaderEvent = z.infer<typeof readerEventSchema>;
export interface BiometricReaderAdapter {
  vendor: ReaderVendor;
  protocol: string;
  nativeVerified: boolean;
  normalize(payload: unknown): ReaderEvent;
}
function nativeStub(vendor: ReaderVendor, protocol: string): BiometricReaderAdapter {
  return { vendor, protocol, nativeVerified: false, normalize: () => {
    throw new Error(`Adaptador ${vendor}: falta verificar modelo y protocolo del equipo.`);
  } };
}
export const readerAdapters: Record<ReaderVendor, BiometricReaderAdapter> = {
  generic: { vendor: "generic", protocol: "Aurora JSON v1", nativeVerified: false, normalize: payload => readerEventSchema.parse(payload) },
  zkteco: nativeStub("zkteco", "ADMS / push"),
  hikvision: nativeStub("hikvision", "ISAPI"),
  suprema: nativeStub("suprema", "BioStar"),
  anviz: nativeStub("anviz", "SDK / exportación"),
};
// Gateways must translate native payloads before sending this canonical format.
export function verifyReaderSignature(raw: string, timestamp: string, signature: string, secret: string, now = Date.now()) {
  if (!/^\d{10}$/.test(timestamp) || !/^v1=[a-f0-9]{64}$/.test(signature) || !/^[a-f0-9]{64}$/.test(secret)) return false;
  if (Math.abs(now - Number(timestamp) * 1000) > 300_000) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(3), "hex"));
}
export function readerBodyHash(raw: string) { return createHash("sha256").update(raw).digest("hex"); }
export async function boundedReaderBody(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 8192) throw new Error("Payload too large");
  if (!request.body) throw new Error("Empty body");
  const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      total += value.byteLength;
      if (total > 8192) { await reader.cancel(); throw new Error("Payload too large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks).toString("utf8");
}
