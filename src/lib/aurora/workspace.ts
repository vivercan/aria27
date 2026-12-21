import { z } from "zod";
import { jurisdictions } from "./jurisdictions";
const text = (max = 250) => z.string().trim().max(max).default("");
export const workspaceSchema = z.object({
  company_name: text(), legal_name: text(), tax_id: text(13), address: text(700), city: text(120), state: text(120),
  representative: text(), hr_name: text(), contact_email: z.union([z.email(), z.literal("")]).default(""), phone: text(40),
  departments: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
  locations: z.array(z.string().trim().min(1).max(150)).max(100).default([]),
  requested_information: text(4000), request_instructions: text(4000),
  face_checkin_url: z.union([z.url().refine(v=>v.startsWith("https://"),"Usa un enlace HTTPS"),z.literal("")]).default(""),
  face_admin_url: z.union([z.url().refine(v=>v.startsWith("https://"),"Usa un enlace HTTPS"),z.literal("")]).default(""),
  fingerprint_device_model: text(),
  study_provider: text(), study_provider_email: z.union([z.email(), z.literal("")]).default(""),
}).strict();
export type WorkspaceSettings = z.infer<typeof workspaceSchema>;
export const emptyWorkspace = (): WorkspaceSettings => workspaceSchema.parse({});
export const templateCategories = { contratacion: "Contratación", separacion: "Separación laboral", personal: "Personal", seguimiento: "Seguimiento", personalizado: "Personalizado" } as const;
export const templateSchema = z.object({
  name: z.string().trim().min(1, "Escribe el nombre").max(200),
  jurisdiction: z.enum(Object.keys(jurisdictions) as [keyof typeof jurisdictions, ...(keyof typeof jurisdictions)[]]).default("MX"),
  category: z.enum(["contratacion", "separacion", "personal", "seguimiento", "personalizado"]),
  body: z.string().trim().min(1, "Escribe el contenido").max(40000),
  notes: text(3000), source_url: z.union([z.url().refine(v => /^https:\/\//i.test(v), "Usa un enlace HTTPS"), z.literal("")]).default(""),
  review_status: z.enum(["borrador", "revisado"]).default("borrador"), reviewed_by: text(),
  reviewed_on: z.union([z.iso.date(), z.literal(""), z.null()]).transform(v => v || null).default(null),
  active: z.boolean().default(true), base_key: text(80),
}).strict().superRefine((v, ctx) => {
  if (v.review_status === "revisado" && (!v.reviewed_by || !v.reviewed_on)) ctx.addIssue({ code: "custom", path: ["reviewed_by"], message: "Indica quién revisó la plantilla y en qué fecha" });
  const remainder = v.body.replace(marker, "");
  if (remainder.includes("{{") || remainder.includes("}}") || templateFields(v.body).length > 80) ctx.addIssue({ code: "custom", path: ["body"], message: "Revisa las dobles llaves; usa hasta 80 campos de 1 a 80 caracteres" });
});
export type TemplateValues = z.infer<typeof templateSchema>;
export type TemplateRecord = TemplateValues & { id: string; updated_at: string };
const marker = /\{\{\s*([^{}]{1,80}?)\s*\}\}/g;
export function templateFields(body: string) { return [...new Set([...body.matchAll(marker)].map(m => m[1].trim()))]; }
export function renderTemplate(body: string, values: Record<string, string>) {
  return body.replace(marker, (_, field: string) => { const key = field.trim(); return Object.prototype.hasOwnProperty.call(values, key) && values[key].trim() ? values[key] : `{{${key}}}`; });
}
export function missingTemplateFields(body: string, values: Record<string, string>) { return templateFields(body).filter(key => !Object.prototype.hasOwnProperty.call(values, key) || !values[key]?.trim()); }
export function documentHtml(title: string, body: string, draft: boolean) {
  const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escape(title)}</title><style>body{font:15px/1.65 Arial,sans-serif;color:#172033;max-width:780px;margin:40px auto;padding:0 26px}h1{font-size:24px}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}.draft{border:1px solid #a87318;padding:10px;color:#714c13}@media print{body{margin:0;max-width:none}h1{break-after:avoid}}</style></head><body>${draft ? '<p class="draft">BORRADOR · Completar y revisar antes de utilizar.</p>' : ''}<h1>${escape(title)}</h1><pre>${escape(body)}</pre></body></html>`;
}
export function workspaceVariables(settings: WorkspaceSettings, person?: Record<string, unknown>) {
  return {
    "empresa.nombre": settings.legal_name || settings.company_name, "empresa.rfc": settings.tax_id, "empresa.domicilio": settings.address,
    "empresa.ciudad": settings.city, "empresa.estado": settings.state, "empresa.representante": settings.representative,
    "rh.nombre": settings.hr_name, "rh.correo": settings.contact_email, "rh.telefono": settings.phone,
    "persona.nombre": String(person?.full_name || ""), "persona.puesto": String(person?.position || ""),
    "persona.area": String(person?.department || ""), "persona.ingreso": String(person?.start_date || ""),
    "persona.correo": String(person?.email || ""), "persona.telefono": String(person?.phone || ""),
    "fecha": new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeZone: "America/Mexico_City" }).format(new Date()),
  };
}
