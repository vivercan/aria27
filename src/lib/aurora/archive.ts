import { createHash } from "node:crypto";
export const DOSSIER_ARCHIVE_LIMIT = 32 * 1024 * 1024;
export function archiveName(id: string, name: string) { return `${id}_${name.replace(/[\x00-\x1f\x7f\\/<>:"|?*]/g, "_").replace(/\.\./g, "_").slice(0, 150) || "documento"}`; }
export function verifyOriginal(bytes: Uint8Array, record: { size_bytes: number; content_sha256?: string | null }) {
  if (bytes.byteLength !== record.size_bytes) throw new Error("Un original tiene tamaño distinto al registrado. No se entregó un expediente parcial.");
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (record.content_sha256 && hash !== record.content_sha256) throw new Error("Un original no coincide con su huella registrada. No se entregó el ZIP.");
  return hash;
}
export function privateStoragePath(path: string, workspace: string, id: string) {
  return new RegExp(`^documents/(?:${workspace}/)?${id}\\.(?:pdf|jpg|png|txt|docx)$`, "i").test(path);
}
