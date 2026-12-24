import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { TEMPLATE_BASES } from "@/lib/aurora/template-bases";
import { missingTemplateFields, renderTemplate, templateSchema, type TemplateValues } from "@/lib/aurora/workspace";
import { jurisdictions } from "@/lib/aurora/jurisdictions";
import { exportPdf, exportWord } from "@/lib/aurora/export-document";
import { archiveTemplateId, archivedTemplate } from "@/lib/aurora/legal-catalog";
import { TEMPLATE_COLUMNS } from "@/lib/aurora/legal-catalog-server";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const inputSchema = z.object({ id: z.string().min(1).max(100), updated_at: z.string().max(80), format: z.enum(["pdf", "docx"]), values: z.record(z.string().max(80), z.string().max(5000)) }).strict().refine(v => Object.keys(v.values).length <= 120);
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const input = inputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return json({ error: "Revisa los datos del documento" }, 400);
  let template: TemplateValues | undefined = TEMPLATE_BASES.find(t => t.id === input.data.id);
  const archivedId = archiveTemplateId(input.data.id);
  if (archivedId) {
    if (!archivedId.success) return json({ error: "No se encontró el formato" }, 404);
    const r = await getSupabaseAdmin().from("template_catalog").select(TEMPLATE_COLUMNS).eq("id", archivedId.data).eq("source_type", "borrador").eq("format", "docx").maybeSingle();
    if (r.error) return dbError(r.error);
    if (!r.data) return json({ error: "No se encontró el formato" }, 404);
    if (r.data.content_hash !== input.data.updated_at) return json({ error: "La versión no coincide. Vuelve a abrir el machote." }, 409);
    try { template = archivedTemplate(r.data); }
    catch { return json({ error: "El formato requiere revisar sus metadatos antes de exportarse" }, 409); }
  }
  if (!template) {
    if (!z.uuid().safeParse(input.data.id).success) return json({ error: "No se encontró el formato" }, 404);
    const result = await getSupabaseAdmin().from("aurora_templates").select("*").eq("id", input.data.id).maybeSingle();
    if (result.error) return dbError(result.error);
    if (!result.data) return json({ error: "No se encontró el formato" }, 404);
    if (result.data.updated_at !== input.data.updated_at) return json({ error: "La plantilla cambió. Vuelve al catálogo y revisa su versión actual antes de descargar." }, 409);
    const { id: _id, created_at: _ca, updated_at: _ua, created_by: _cb, updated_by: _ub, ...values } = result.data;
    template = templateSchema.parse(values);
  }
  if (!template.active) return json({ error: "Este formato está archivado" }, 409);
  const body = renderTemplate(template.body, input.data.values);
  if (body.length > 120000) return json({ error: "El documento supera el tamaño permitido" }, 400);
  const draft = template.review_status !== "revisado" || missingTemplateFields(template.body, input.data.values).length > 0;
  const document = { title: template.name, body, draft, scope: jurisdictions[template.jurisdiction], review: template.review_status === "revisado" ? `Revisión registrada: ${template.reviewed_by} · ${template.reviewed_on}. Aplicar únicamente al alcance documentado.` : "Pendiente de revisión para su uso concreto.", source: template.source_url };
  try {
    const bytes = input.data.format === "pdf" ? await exportPdf(document) : await exportWord(document);
    const filename = template.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "_").slice(0, 90) || "Formato_Aurora";
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": input.data.format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename="${filename}.${input.data.format}"`, "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" } });
  } catch (e) { return json({ error: e instanceof Error ? e.message : "No fue posible generar el documento" }, 422); }
}
