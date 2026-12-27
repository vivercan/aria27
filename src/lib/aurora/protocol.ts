import { z } from "zod";
import { labels } from "./fields";
import type { WorkspaceSettings } from "./workspace";
import { socioeconomicLines } from "./socioeconomic";

export const communicationKinds = { request_info: "Pedir información", request_study: "Solicitar estudio", dossier: "Enviar expediente" } as const;
export const mailStatuses: Record<string, string> = { draft: "Borrador", sending: "En proceso · verificar", accepted: "Aceptado por el correo", delivered: "Entregado", bounced: "Rebotado", complained: "Marcado como no deseado", failed: "No aceptado", uncertain: "Resultado por verificar" };
const optionalText = (max: number) => z.string().trim().max(max).default("");
const uniqueIds = z.array(z.uuid()).max(15).refine(v => new Set(v).size === v.length, "No repitas selecciones").default([]);
export const communicationSchema = z.object({
  id: z.uuid(), candidate_id: z.uuid(), kind: z.enum(["request_info", "request_study", "dossier"]),
  recipient: z.email().max(254), subject: z.string().trim().min(1).max(200).regex(/^[^\r\n]+$/, "Escribe el asunto en una línea"),
  body: z.string().trim().min(1).max(12000), document_ids: uniqueIds, evaluation_ids: uniqueIds,
  include_profile: z.boolean().default(false), responsible: z.string().trim().min(1, "Indica al responsable").max(200),
  consent_reference: optionalText(1000), consent_date: z.union([z.iso.date(), z.literal(""), z.null()]).transform(v => v || null).default(null),
}).strict().superRefine((v, ctx) => {
  if ((v.kind !== "request_info" || v.include_profile || v.document_ids.length || v.evaluation_ids.length) && (!v.consent_reference || !v.consent_date)) ctx.addIssue({ code: "custom", path: ["consent_reference"], message: "Registra la autorización para compartir esta información con el destinatario" });
  if (v.kind === "request_study" && !v.evaluation_ids.length) ctx.addIssue({ code: "custom", path: ["evaluation_ids"], message: "Selecciona el estudio que solicitas" });
});
export type CommunicationInput = z.infer<typeof communicationSchema>;
export type ProtocolRecord = { id: string; [key: string]: unknown };
export type SelectedDocument = { id: string; name: string; size_bytes: number; mime_type: string; updated_at: string; candidate_id: string | null; evaluation_id: string | null; storage_path?: string };
export type Communication = CommunicationInput & { final_text: string; from_address: string; reply_to: string; attachments: SelectedDocument[]; status: string; provider_id: string | null; provider_event: string | null; created_at: string; updated_at: string };
export const MAX_MAIL_BYTES = 8 * 1024 * 1024;
export function validateSelection(candidateId: string, selectedIds: string[], docs: SelectedDocument[], relatedEvaluations: ProtocolRecord[]) {
  const ownEvaluations = new Set(relatedEvaluations.filter(e => e.candidate_id === candidateId).map(e => e.id));
  if (docs.length !== selectedIds.length || docs.some(d => !selectedIds.includes(d.id) || !(d.candidate_id === candidateId || (d.evaluation_id && ownEvaluations.has(d.evaluation_id))))) throw new Error("Selecciona únicamente documentos de este candidato o sus estudios");
  if (docs.reduce((n, d) => n + d.size_bytes, 0) > MAX_MAIL_BYTES) throw new Error("Selecciona hasta 8 MB de adjuntos por correo");
}
export function buildMailText(input: CommunicationInput, candidate: ProtocolRecord, evaluations: ProtocolRecord[]) {
  if (evaluations.length !== input.evaluation_ids.length || evaluations.some(e => e.candidate_id !== candidate.id || !input.evaluation_ids.includes(e.id))) throw new Error("Los estudios deben pertenecer a este candidato");
  const parts = [input.body];
  if (input.include_profile) parts.push("FICHA DEL CANDIDATO", ...[["Nombre", "full_name"], ["Puesto", "desired_role"], ["Ubicación", "location"], ["Habilidades", "skills"], ["Experiencia", "experience"]].map(([label, key]) => `${label}: ${String(candidate[key] || "Sin registrar")}`));
  for (const e of evaluations) {
    const title = labels[String(e.type)] || String(e.type);
    if (input.kind === "request_study") {
      parts.push(`ESTUDIO SOLICITADO: ${title}`, `Candidato: ${String(candidate.full_name)}`, `Instrumento: ${String(e.instrument || "Por acordar")}`, `Responsable: ${String(e.responsible || input.responsible)}`, `Fecha prevista: ${String(e.scheduled_on || "Por acordar")}`);
    } else {
      if (e.status !== "completado" || !e.findings || !e.completed_on || !e.source_reference) throw new Error("Solo puedes incluir resultados de estudios completados y documentados");
      parts.push(`RESULTADO REGISTRADO: ${title}`, `Instrumento: ${String(e.instrument || "No aplica")}`, `Proveedor: ${String(e.provider || "Sin registrar")}`, `Responsable: ${String(e.responsible)}`, `Aplicación: ${String(e.completed_on)}`, `Fuente: ${String(e.source_reference)}`, String(e.findings), ...socioeconomicLines(e.socioeconomic));
    }
  }
  if (input.evaluation_ids.length && input.kind !== "request_study") parts.push("Resultados aportados por su responsable. No representan una evaluación automática ni una recomendación de contratación.");
  return parts.join("\n\n");
}
export function initialMail(kind: CommunicationInput["kind"], candidate: ProtocolRecord, settings: WorkspaceSettings) {
  const name = String(candidate.full_name || "");
  const signature = settings.hr_name || "Aurora RH";
  if (kind === "request_info") return { recipient: String(candidate.email || ""), subject: `Información para tu proceso · ${name}`, body: `Hola, ${name}.\n\nPara continuar con tu proceso, comparte lo siguiente:\n${settings.requested_information || "CV actualizado y disponibilidad para una entrevista."}\n\n${settings.request_instructions || "Responde a este correo. Antes de cualquier estudio, acordaremos su alcance y autorización."}\n\n${signature}` };
  if (kind === "request_study") return { recipient: settings.study_provider_email, subject: `Solicitud de estudio · ${name}`, body: `Hola${settings.study_provider ? ", " + settings.study_provider : ""}.\n\nSolicito confirmar disponibilidad, alcance, instrumento y fecha de los estudios seleccionados para ${name}. La aplicación debe respetar la autorización documentada.\n\nPor favor, confirma antes de iniciar.\n\n${signature}` };
  return { recipient: String(candidate.email || ""), subject: `Expediente · ${name}`, body: `Hola.\n\nComparto la información y los documentos seleccionados del expediente de ${name}, para el propósito autorizado.\n\n${signature}` };
}
export function providerStatus(event: string) {
  if (["delivered", "opened", "clicked"].includes(event)) return "delivered";
  if (["bounced", "complained", "failed"].includes(event)) return event;
  return "accepted";
}
