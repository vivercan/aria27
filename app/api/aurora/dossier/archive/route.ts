import { NextRequest } from "next/server";
import { z } from "zod";
import { zipSync, strToU8 } from "fflate";
import { randomUUID } from "node:crypto";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { loadDossier } from "@/lib/aurora/dossier-server";
import { buildDossier, dossierCoverage } from "@/lib/aurora/dossier";
import { exportPdf, exportWord } from "@/lib/aurora/export-document";
import { csvCell } from "@/lib/aurora/schema";
import { DOSSIER_ARCHIVE_LIMIT, archiveName, privateStoragePath, verifyOriginal } from "@/lib/aurora/archive";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = z.object({ candidate_id: z.uuid() }).strict().safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Selecciona un candidato" }, 400);
  const db = auroraDb(auth), result = await loadDossier(db, parsed.data.candidate_id);
  if (result.error) return dbError(result.error);
  if (!result.data) return json({ error: "No se encontró el candidato" }, 404);
  const data = result.data;
  if (!dossierCoverage(data)) return json({ error: "El expediente supera 200 estudios o documentos. No se exportó un corte incompleto." }, 409);
  if (data.documents.length > 50 || data.documents.reduce((sum, d) => sum + d.size_bytes, 0) > DOSSIER_ARCHIVE_LIMIT) return json({ error: "El ZIP admite hasta 50 originales y 32 MB por expediente. Descarga los archivos individuales desde Documentos." }, 413);
  try {
    const now = new Date(), document = buildDossier(data, now, "AUR-ZIP-" + randomUUID());
    if (document.body.length > 250000) return json({ error: "El informe supera el tamaño permitido" }, 413);
    const records = data.documents.length ? await db.from("aurora_documents").select("id,name,storage_path,size_bytes,content_sha256,candidate_id,evaluation_id,supersedes_id,expires_on").in("id", data.documents.map(d => d.id)) : { data: [], error: null };
    if (records.error) return dbError(records.error);
    if (records.data?.length !== data.documents.length) return json({ error: "Cambió el índice del expediente. Actualiza antes de exportar." }, 409);
    const files: Record<string, Uint8Array> = {}, index = [["Archivo", "ID", "Vínculo", "Bytes", "SHA256 al exportar", "Huella original registrada", "Versión anterior", "Vencimiento"]];
    let total = 0;
    for (const record of records.data || []) {
      if (!privateStoragePath(record.storage_path, auth.workspace_id, record.id)) throw new Error("La ubicación de un original requiere revisión. No se exportó un ZIP parcial.");
      const stored = await db.storage.from("aurora-rh").download(record.storage_path);
      if (stored.error || !stored.data) throw new Error("No se pudo recuperar un original. Reintenta la exportación completa.");
      const bytes = new Uint8Array(await stored.data.arrayBuffer()); total += bytes.length;
      if (total > DOSSIER_ARCHIVE_LIMIT) throw new Error("Los originales superan 32 MB.");
      const hash = verifyOriginal(bytes, record), name = "originales/" + archiveName(record.id, record.name);
      files[name] = bytes;
      index.push([name, record.id, record.evaluation_id ? "evaluacion:" + record.evaluation_id : "candidato:" + record.candidate_id, String(bytes.length), hash, record.content_sha256 || "Sin huella histórica; calculada en este corte", record.supersedes_id || "", record.expires_on || ""]);
    }
    try {files["informe.pdf"] = new Uint8Array(await exportPdf(document));}
    catch(error){if(error instanceof Error&&error.message.includes("Descarga Word"))files["informe.docx"]=new Uint8Array(await exportWord(document));else throw error;}
    files["indice.csv"] = strToU8("\ufeff" + index.map(row => row.map(csvCell).join(",")).join("\r\n"));
    files["LEEME.txt"] = strToU8(`AURORA RH · expediente interno\nCorte: ${now.toISOString()}\nIncluye únicamente archivos autorizados por la sesión y vinculados al candidato o sus estudios en esta empresa. Se conservan todas las versiones, incluidas las sustituidas. El índice distingue la huella histórica de la calculada al exportar. Un archivo sin huella histórica no queda autenticado por este corte. El informe se entrega en PDF o, cuando su alfabeto lo requiere, en Word para conservar los caracteres. No acredita identidad ni veracidad.\n`);
    const archive = zipSync(files, { level: 0 });
    let offset = 0;
    const stream = new ReadableStream<Uint8Array>({ pull(controller) { if (offset >= archive.length) { controller.close(); return; } controller.enqueue(archive.subarray(offset, offset + 65536)); offset += 65536; } });
    return new Response(stream, { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="Expediente_Aurora_${data.candidate.id}.zip"`, "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "No se pudo generar el expediente" }, 422); }
}
