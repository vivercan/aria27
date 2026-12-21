import sharp from "sharp";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { FACEID_IMAGE_BYTES, FACEID_THRESHOLD } from "./faceid";

// Never accept a destination from a browser or follow a redirect carrying the key.
const FACEID_ORIGIN = "https://104.248.119.60.nip.io";
export class FaceIDError extends Error {
  constructor(message: string, public status = 503) { super(message); }
}
export async function faceIDKey(tenant: string) {
  const { data, error } = await getSupabaseAdmin().rpc("aurora_faceid_key", { p_tenant: tenant });
  if (error || !z.uuid().safeParse(data).success) throw new FaceIDError("Configura primero la conexión facial.");
  return data as string;
}
export async function boundedFaceIDBody(request: Request | Response, max: number) {
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > max)) throw new FaceIDError("El archivo excede el tamaño permitido.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new FaceIDError("Falta el contenido de la solicitud.", 400);
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.length;
      if (size > max) { await reader.cancel(); throw new FaceIDError("El archivo excede el tamaño permitido.", 413); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks, size);
}
export async function normalizeFaceIDImage(file: File) {
  if (!file.size || file.size > FACEID_IMAGE_BYTES || !["image/jpeg", "image/png"].includes(file.type)) {
    throw new FaceIDError("Usa una fotografía JPG o PNG de hasta 2 MB.", 400);
  }
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const image = sharp(bytes, { limitInputPixels: 16_777_216, failOn: "error" });
    const meta = await image.metadata();
    if ((meta.format === "jpeg" ? "image/jpeg" : meta.format === "png" ? "image/png" : "") !== file.type ||
      !meta.width || !meta.height || meta.width < 160 || meta.height < 160 ||
      meta.width > 4096 || meta.height > 4096 || (meta.pages || 1) !== 1) throw new Error("invalid");
    // Decode/re-encode, apply orientation and remove EXIF/GPS metadata.
    return await image.rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer();
  } catch { throw new FaceIDError("La imagen no es válida. Usa una fotografía clara de una sola persona.", 400); }
}
type ProviderPath = "/api/v1/recognition/subjects/" | "/api/v1/recognition/recognize" | "/api/v1/recognition/faces";
async function providerJSON(key: string, path: ProviderPath, query?: URLSearchParams, image?: Buffer): Promise<unknown> {
  if (!z.uuid().safeParse(key).success) throw new FaceIDError("La conexión facial necesita una clave válida.");
  const body = image ? new FormData() : undefined;
  body?.append("file", new Blob([new Uint8Array(image!)]), "face.jpg");
  try {
    const response = await fetch(`${FACEID_ORIGIN}${path}${query ? "?" + query : ""}`, {
      method: body ? "POST" : "GET", headers: { "x-api-key": key }, body,
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 400) throw new FaceIDError("No se detectó un rostro válido. Acércate con buena luz.", 422);
      throw new FaceIDError("El servicio facial no respondió correctamente. Revisa la conexión.");
    }
    return JSON.parse((await boundedFaceIDBody(response, 256 * 1024)).toString("utf8"));
  } catch (error) {
    if (error instanceof FaceIDError) throw error;
    // No raw provider body, URL parameters, photo or credentials in logs/errors.
    throw new FaceIDError("No se pudo confirmar la respuesta del servicio facial.");
  }
}
export async function probeFaceID(key: string) {
  const result = await providerJSON(key, "/api/v1/recognition/subjects/");
  if (!z.object({ subjects: z.array(z.string()).max(10000) }).safeParse(result).success) throw new FaceIDError("Respuesta facial no válida.");
}
const recognitionSchema = z.object({ result: z.array(z.object({ subjects: z.array(z.object({
  subject: z.string(), similarity: z.number().finite().min(0).max(1),
})).max(2) })).max(2) });
export function singleFace(payload: unknown) {
  const parsed = recognitionSchema.safeParse(payload);
  if (!parsed.success || parsed.data.result.length !== 1) throw new FaceIDError("Debe aparecer una sola persona frente a la cámara.", 422);
  return parsed.data.result[0];
}
export function recognizedEmployee(payload: unknown) {
  const subjects = singleFace(payload).subjects;
  const top = subjects[0];
  if (!top || top.similarity < FACEID_THRESHOLD || (subjects[1]?.similarity || 0) >= FACEID_THRESHOLD) {
    throw new FaceIDError("No se pudo confirmar tu rostro. Acércate con buena luz o solicita ayuda.", 422);
  }
  if (!z.uuid().safeParse(top.subject).success) throw new FaceIDError("Este rostro todavía no está vinculado a un empleado de ARIA.", 409);
  return top.subject;
}
export async function recognizeFaceID(key: string, image: Buffer) {
  return recognizedEmployee(await providerJSON(key, "/api/v1/recognition/recognize",
    new URLSearchParams({ limit: "2", prediction_count: "2", det_prob_threshold: "0.8" }), image));
}
export async function enrollFaceID(key: string, employee: string, image: Buffer) {
  const result = z.object({ image_id: z.uuid(), subject: z.string() }).safeParse(await providerJSON(key,
    "/api/v1/recognition/faces", new URLSearchParams({ subject: employee, det_prob_threshold: "0.8" }), image));
  if (!result.success || result.data.subject !== employee) throw new FaceIDError("El alta necesita revisión antes de repetirla.");
  return result.data.image_id;
}
export async function validateEnrollmentFace(key: string, image: Buffer) {
  singleFace(await providerJSON(key, "/api/v1/recognition/recognize",
    new URLSearchParams({ limit: "2", prediction_count: "1", det_prob_threshold: "0.8" }), image));
}
