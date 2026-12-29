import { z } from "zod";
import { jurisdictions } from "./jurisdictions";
import { templateSchema, type TemplateRecord } from "./workspace";

export type ArchivedDocument = {
  id: string; title: string; jurisdiction: string; source_url: string;
  fetched_at: string; content_hash: string; last_amendment: string | null;
  effective_date: string | null; review_status: string; notes: string | null;
  media_type: string; ocr: boolean;
  published_date?: string | null; institution?: string; document_type?: string; family_count?: number; family_key?: string; family_title?: string | null;
};
export type LegalHit = { kind: string; record_id: string; title: string; source_url: string; excerpt: string; document_id?: string | null; institution?: string; document_type?: string; total?: number };
export type ArchivedAuthority = { id: string; entity: string; type: string; name: string;
  address: string | null; phone: string | null; source_url: string; url: string;
  verified_at: string; status: string; competence: string | null };
export type OfficialTemplate = { id: string; name: string; category: string; source_url: string;
  fetched_at: string; content_hash: string; notes: string | null; format: string };
export const legalQuerySchema = z.object({
  mode: z.enum(["documents", "search", "document", "article", "authorities", "noms", "rules"]).default("documents"),
  id: z.uuid().optional(), q: z.string().trim().max(160).default(""),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  jurisdiction: z.string().regex(/^MX(?:-[A-Z]{3})?$/).optional(),
  entity: z.string().min(1).max(80).optional(),
  article: z.string().trim().min(1).max(30).optional(),
  institution: z.string().trim().min(1).max(100).optional(),
  document_type: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(["title", "publication", "incorporation", "relevance"]).default("title"),
}).strict().refine(v => !["document", "article"].includes(v.mode) || !!v.id,
  { message: "Falta el identificador del documento o artículo" });
export function archiveTemplateId(id: string) { return id.startsWith("archive:") ? z.uuid().safeParse(id.slice(8)) : null; }
export function isCatalogTemplate(id: string) { return id.startsWith("base:") || id.startsWith("archive:"); }
// Earlier ingestions stored state names; newer ones use the jurisdiction code.
// Query both without rewriting the provenance of archived originals.
export function documentJurisdictionAliases(value: string) {
  if (value === "MX") return [value];
  const key = value.replace(/^MX-/, "") as keyof typeof jurisdictions;
  const name = jurisdictions[key];
  return name ? [...new Set([value, "MX-" + name, ...(key === "MEX" ? ["MX-México"] : [])])] : [value];
}
export function authorityEntityAliases(value: string) {
  return ["México", "Estado de México"].includes(value) ? ["México", "Estado de México"] : [value];
}
export function combineTemplates(custom: TemplateRecord[], included: TemplateRecord[]) {
  return [...custom, ...included.filter(base => !custom.some(item => item.active && item.base_key === base.base_key && item.jurisdiction === base.jurisdiction))];
}
const archiveRowSchema = z.object({
  id: z.uuid(), name: z.string(), body: z.string(), jurisdiction: z.string(), category: z.string(),
  notes: z.string().nullable(), source_url: z.url(), source_type: z.literal("borrador"),
  format: z.literal("docx"), template_key: z.string(), fetched_at: z.string(),
  content_hash: z.string().regex(/^[a-f0-9]{64}$/), review_status: z.literal("no_revisado"),
});
export function archivedTemplate(value: unknown): TemplateRecord {
  const r = archiveRowSchema.parse(value);
  const jurisdiction = r.jurisdiction === "MX" ? "MX" : r.jurisdiction.replace(/^MX-/, "");
  if (!(jurisdiction in jurisdictions)) throw new Error("Ámbito de plantilla desconocido");
  const category = ["contratacion", "separacion", "personal", "seguimiento", "personalizado"].includes(r.category) ? r.category : "personalizado";
  const values = templateSchema.parse({ name: r.name, body: r.body, jurisdiction, category,
    notes: `${r.notes || ""}\nFuente descargada: ${r.fetched_at.slice(0, 10)} · SHA-256: ${r.content_hash} · No revisado por abogado.`,
    source_url: r.source_url, review_status: "borrador", reviewed_by: "", reviewed_on: null,
    active: true, base_key: r.template_key });
  // The immutable byte hash is the version token; an older exported revision stays identifiable.
  return { ...values, body: r.body, id: "archive:" + r.id, updated_at: r.content_hash };
}
