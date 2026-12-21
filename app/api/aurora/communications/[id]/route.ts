import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { auroraMailer, loadMailSelection, mailConnection } from "@/lib/aurora/mail-server";
import { MAX_MAIL_BYTES, providerStatus, type Communication } from "@/lib/aurora/protocol";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), updated_at: z.iso.datetime({ offset: true }), recipient: z.email(), reviewed: z.literal(true) }).strict(),
  z.object({ action: z.literal("refresh") }).strict(),
]);
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const id = z.uuid().safeParse((await ctx.params).id);
  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!id.success || !parsed.success) return json({ error: "Revisa el destinatario y confirma el contenido" }, 400);
  const db = getSupabaseAdmin();
  const found = await db.from("aurora_communications").select("*").eq("id", id.data).maybeSingle();
  if (found.error) return dbError(found.error);
  if (!found.data) return json({ error: "No se encontró el correo" }, 404);
  const record = found.data as Communication;
  const connection = mailConnection();
  if (!connection.configured || connection.paused) return json({ error: connection.paused ? "El envío está pausado mientras está activo el modo de prueba de correo" : "El servicio de correo requiere configuración" }, 503);
  if (parsed.data.action === "refresh") {
    if (!record.provider_id) return json({ error: "Aún no hay confirmación del proveedor. No repitas el envío sin verificarlo." }, 409);
    try {
      const response = await auroraMailer().emails.get(record.provider_id);
      if (response.error || !response.data) return json({ error: "No se pudo consultar la entrega. Se conserva el estado anterior." }, 502);
      const updated = await db.from("aurora_communications").update({ status: providerStatus(response.data.last_event), provider_event: response.data.last_event, updated_by: auth.email }).eq("id", id.data).eq("updated_at", record.updated_at).select("*").maybeSingle();
      if (updated.error) return dbError(updated.error);
      if (!updated.data) return json({ error: "El estado cambió. Recarga el protocolo." }, 409);
      return json({ item: updated.data });
    } catch { return json({ error: "No se pudo verificar la entrega. Intenta consultar más tarde." }, 502); }
  }
  if (record.status !== "draft" || record.updated_at !== parsed.data.updated_at) return json({ error: "Este correo ya fue procesado o cambió. Recarga el protocolo; no se volverá a enviar." }, 409);
  if (parsed.data.recipient !== record.recipient) return json({ error: "El destinatario no coincide con el correo revisado" }, 409);
  if (!record.reply_to) return json({ error: "Guarda el correo de contacto en Configuración y prepara un nuevo borrador" }, 400);
  if (record.from_address !== connection.from) return json({ error: "Cambió el remitente. Prepara un nuevo borrador para revisarlo." }, 409);
  const attachments: { filename: string; content: Buffer; contentType: string }[] = [];
  try {
    const { docs } = await loadMailSelection(record.candidate_id, record.document_ids, []);
    let bytes = 0;
    for (const doc of docs) {
      const snapshot = record.attachments.find(d => d.id === doc.id);
      if (!snapshot || snapshot.updated_at !== doc.updated_at || snapshot.size_bytes !== doc.size_bytes) return json({ error: "Cambió un documento. Prepara un nuevo borrador para revisar los adjuntos." }, 409);
      const file = await db.storage.from("aurora-rh").download(doc.storage_path!);
      if (file.error || !file.data) return json({ error: "No se pudo cargar un adjunto. No se ha enviado el correo." }, 502);
      bytes += file.data.size;
      if (bytes > MAX_MAIL_BYTES || file.data.size !== doc.size_bytes) return json({ error: "El tamaño de los adjuntos cambió o supera 8 MB. Revisa la selección." }, 400);
      attachments.push({ filename: doc.name.replace(/[\r\n/\\]/g, "_"), content: Buffer.from(await file.data.arrayBuffer()), contentType: doc.mime_type });
    }
  } catch (error) { return json({ error: error instanceof Error ? error.message : "No se pudo verificar el expediente" }, 400); }
  // Claim before contacting the provider: a second click cannot submit the same record.
  const claimed = await db.from("aurora_communications").update({ status: "sending", reviewed_at: new Date().toISOString(), attempted_at: new Date().toISOString(), updated_by: auth.email }).eq("id", id.data).eq("status", "draft").eq("updated_at", record.updated_at).select("id").maybeSingle();
  if (claimed.error) return dbError(claimed.error);
  if (!claimed.data) return json({ error: "Este correo ya se está procesando. Recarga para ver su estado." }, 409);
  let state: { status: string; provider_id?: string; error_code?: string };
  try {
    const result = await auroraMailer().emails.send({ from: record.from_address, to: [record.recipient], replyTo: record.reply_to, subject: record.subject, text: record.final_text, ...(attachments.length ? { attachments } : {}) }, { idempotencyKey: `aurora/${record.id}` });
    if (result.data?.id) state = { status: "accepted", provider_id: result.data.id };
    else {
      const code = result.error?.name || "unknown";
      const rejected = ["validation_error", "missing_required_field", "invalid_access", "invalid_api_key", "missing_api_key", "restricted_api_key", "daily_quota_exceeded", "monthly_quota_exceeded", "rate_limit_exceeded"].includes(code);
      state = { status: rejected ? "failed" : "uncertain", error_code: code };
    }
  } catch { state = { status: "uncertain", error_code: "connection_interrupted" }; }
  const stored = await db.from("aurora_communications").update({ ...state, updated_by: auth.email }).eq("id", id.data).eq("status", "sending").select("*").maybeSingle();
  if (stored.error || !stored.data) return json({ error: "El proveedor fue contactado, pero falta confirmar el registro. No repitas el envío; revisa su estado." }, 502);
  return json({ item: stored.data });
}
