import { describe, expect, it } from "vitest";
import records from "../scripts/legal-load/manifests/template_catalog.json";
import { archivedTemplate, combineTemplates, isCatalogTemplate, legalQuerySchema } from "@/lib/aurora/legal-catalog";
import { TEMPLATE_BASES } from "@/lib/aurora/template-bases";
import { templateFields } from "@/lib/aurora/workspace";
const drafts = records.filter(r => r.source_type === "borrador" && r.format === "docx");
describe("Catálogo archivado de Aurora", () => {
  it("admite los 64 modelos reales sin elevar su revisión y conserva la trazabilidad", () => {
    expect(drafts).toHaveLength(64);
    for (const r of drafts) {
      const t = archivedTemplate(r);
      expect(t.review_status).toBe("borrador"); expect(t.reviewed_by).toBe("");
      expect(t.updated_at).toBe(r.content_hash); expect(t.source_url).toBe(r.source_url);
      expect(t.body).toBe(r.body); expect(templateFields(t.body).length).toBeGreaterThan(0);
      expect(t.notes).toContain(r.content_hash); expect(isCatalogTemplate(t.id)).toBe(true);
    }
  });
  it("conserva la prioridad de personalizaciones, sin confundir jurisdicciones o archivadas", () => {
    const b = TEMPLATE_BASES[0], custom = { ...b, id: "personalizado", name: "Mi contrato" };
    expect(combineTemplates([custom], [b])).toEqual([custom]);
    expect(combineTemplates([{ ...custom, jurisdiction: "AGU" }], [b])).toHaveLength(2);
    expect(combineTemplates([{ ...custom, active: false }], [b])).toHaveLength(2);
  });
  it("rechaza formatos oficiales o revisados en el adaptador de borradores", () => {
    expect(() => archivedTemplate({ ...drafts[0], source_type: "oficial" })).toThrow();
    expect(() => archivedTemplate({ ...drafts[0], review_status: "revisado_abogado" })).toThrow();
    expect(() => archivedTemplate({ ...drafts[0], jurisdiction: "XX" })).toThrow();
  });
  it("limita búsquedas y no acepta URLs, rutas, tablas o paginación arbitrarias", () => {
    for (const q of [{ q: "x".repeat(161) }, { mode: "document" }, { offset: -1 }, { offset: 1.5 }, { table: "users" }, { path: "../secrets" }, { mode: "article", id: "not-a-uuid" }]) expect(legalQuerySchema.safeParse(q).success).toBe(false);
    expect(legalQuerySchema.safeParse({ mode: "search", q: "horas extra 2027" }).success).toBe(true);
    expect(legalQuerySchema.safeParse({ jurisdiction: "MX-AGU" }).success).toBe(true);
  });
});
