import { z } from "zod";

export const candidateStages = ["nuevo", "contactado", "entrevista", "evaluacion", "oferta", "contratado", "archivado"] as const;
const optionalId = z.union([z.uuid(), z.literal(""), z.null()]).transform(v => v || null);
const optionalDate = z.union([z.iso.date(), z.literal(""), z.null()]).transform(v => v || null);
export const agendaValues = z.object({
  title: z.string().trim().min(1).max(200), kind: z.enum(["entrevista", "evaluacion", "seguimiento"]),
  starts_at: z.iso.datetime({ offset: true }), ends_at: z.union([z.iso.datetime({ offset: true }), z.null()]),
  status: z.enum(["programado", "completado", "cancelado"]).default("programado"),
  candidate_id: optionalId, vacancy_id: optionalId, assigned_account_id: optionalId,
  notes: z.string().trim().max(4000).default(""),
}).strict().refine(v => !v.ends_at || Date.parse(v.ends_at) >= Date.parse(v.starts_at), { message: "El final debe ser posterior al inicio", path: ["ends_at"] });
export const operationInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("candidate"), id: z.uuid(), updated_at: z.iso.datetime({ offset: true }),
    values: z.object({ stage: z.enum(candidateStages), assigned_account_id: optionalId, follow_up_on: optionalDate, vacancy_id: optionalId }).strict() }).strict(),
  z.object({ action: z.literal("vacancy"), id: z.uuid(), updated_at: z.iso.datetime({ offset: true }),
    values: z.object({ assigned_account_id: optionalId, document_checklist: z.array(z.string().trim().min(1).max(100)).max(40).refine(a => new Set(a.map(s => s.toLocaleLowerCase("es"))).size === a.length, "No repitas requisitos") }).strict() }).strict(),
  z.object({ action: z.literal("document"), id: z.uuid(), updated_at: z.iso.datetime({ offset: true }),
    values: z.object({ expires_on: optionalDate }).strict() }).strict(),
  z.object({ action: z.literal("agenda"), id: z.uuid(), updated_at: z.iso.datetime({ offset: true }).nullable(), values: agendaValues }).strict(),
]);
export type OperationInput = z.infer<typeof operationInput>;
export type OperationsRow = { id: string; updated_at: string; [key: string]: unknown };
export type Assignee = { id: string; name: string; role: string };
export type AgendaItem = z.infer<typeof agendaValues> & { id: string; updated_at: string };
export type OperationsOverview = {
  today: string; until: string; items: PendingItem[]; total: number; truncated: boolean;
};
export type PendingItem = { id: string; kind: "candidate" | "case" | "evaluation" | "document" | "agenda"; title: string; date: string; overdue: boolean; record_id: string };
export function mexicoDay(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
}
export function addCalendarDays(day: string, days: number) {
  const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}
export function stageDays(entered: unknown, now = new Date()): number | null {
  if (typeof entered !== "string" || !Number.isFinite(Date.parse(entered))) return null;
  return Math.max(0, Math.floor((Date.parse(mexicoDay(now) + "T12:00:00Z") - Date.parse(mexicoDay(new Date(entered)) + "T12:00:00Z")) / 86400000));
}
export function normalizedPhone(value: string) { return value.replace(/[^0-9]/g, ""); }
export function normalizedEmail(value: string) { return value.trim().toLocaleLowerCase("en"); }
export function validDuplicateContact(email: string, phone: string) {
  return (!!email && z.email().safeParse(email).success) || normalizedPhone(phone).length >= 7;
}
export function documentChecklist(required: string[], documents: { category?: string; supersedes_id?: string | null; id: string }[]) {
  const replaced = new Set(documents.map(d => d.supersedes_id).filter(Boolean));
  const actual = new Set(documents.filter(d => !replaced.has(d.id)).map(d => (d.category || "").trim().toLocaleLowerCase("es")));
  return required.map(name => ({ name, present: actual.has(name.trim().toLocaleLowerCase("es")) }));
}
