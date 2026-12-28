import { describe, expect, it } from "vitest";
import { declaredMetadata, type MetadataDocument } from "@/lib/aurora/legal-metadata";
const full_text = 'LEY SINTÉTICA\nNueva Ley publicada en el Diario Oficial de la Federación el 1º de abril de 2000\nÚltima Reforma DOF 15-01-2026\nArtículo 1.- Texto sintético.';
const doc = (extra: Partial<MetadataDocument> = {}): MetadataDocument => ({ id: "synthetic", source_url: "https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf", content_hash: "a".repeat(64), full_text, fetched_at: "2026-12-27T00:00:00Z", review_status: "no_revisado", published_date: null, last_amendment: null, ...extra });
describe("declared official metadata", () => {
  it("captures only literal headers with valid dates", () => {
    const source = doc(); const before = structuredClone(source); const evidence = declaredMetadata(source);
    expect(evidence.published_date?.value_date).toBe("2000-04-01"); expect(evidence.last_amendment?.value_date).toBe("2026-01-15");
    expect(source.full_text).toContain(evidence.published_date?.quote); expect(source).toEqual(before);
  });
  it("preserves reviewed records and existing dates", () => {
    expect(declaredMetadata(doc({ review_status: "revisado_abogado" }))).toEqual({});
    expect(declaredMetadata(doc({ published_date: "2001-01-01" })).published_date).toBeUndefined();
  });
  it("does not infer outside the selected official edition headers", () => {
    expect(declaredMetadata(doc({ source_url: "https://www.imss.gob.mx/manual.pdf" }))).toEqual({});
    expect(declaredMetadata(doc({ full_text: "Artículo 1.- Se cita la Última Reforma DOF 15-01-2026\n\f\nÚltima Reforma DOF 20-02-2026" }))).toEqual({});
  });
  it.each(["Última Reforma DOF 01-01-2030", "Última Reforma DOF 31-02-2026", "Última Reforma DOF 01-01-2026\nÚltima Reforma DOF 02-01-2026"])("rejects invalid, future or ambiguous evidence: %s", text => {
    expect(declaredMetadata(doc({ full_text: text }))).toEqual({});
  });
  it("preserves literal evidence through line breaks and repeated headers", () => {
    const text = full_text.replace("Diario Oficial", "Diario\nOficial") + "\nÚltima Reforma DOF 15-01-2026";
    const evidence = declaredMetadata(doc({ full_text: text })); expect(Object.keys(evidence)).toHaveLength(2); expect(text).toContain(evidence.published_date?.quote);
  });
});
