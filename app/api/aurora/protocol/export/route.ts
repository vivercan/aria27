import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { buildDossier, dossierCoverage } from "@/lib/aurora/dossier";
import { loadDossier } from "@/lib/aurora/dossier-server";
import { exportPdf, exportWord } from "@/lib/aurora/export-document";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const inputSchema = z.object({ candidate_id: z.uuid(), format: z.enum(["pdf", "docx"]) }).strict();

export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const input = inputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return json({ error: "Selecciona un candidato y un formato válido" }, 400);
  const result = await loadDossier(getSupabaseAdmin(), input.data.candidate_id);
  if (result.error) return dbError(result.error);
  if (!result.data) return json({ error: "No se encontró al candidato" }, 404);
  if (!dossierCoverage(result.data)) return json({ error: "Este expediente supera los 200 estudios o documentos por consulta. No se exportó un informe parcial." }, 409);
  try {
    const document = buildDossier(result.data, new Date(), `AUR-DOC-${randomUUID()}`);
    if (document.body.length > 250000) return json({ error: "El expediente supera el tamaño de exportación. Consulta los estudios individuales." }, 413);
    const bytes = input.data.format === "pdf" ? await exportPdf(document) : await exportWord(document);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": input.data.format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Expediente_Aurora_${input.data.candidate_id}.${input.data.format}"`,
      "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "No fue posible generar el expediente" }, 422);
  }
}
