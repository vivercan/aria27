import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { buildDossier, dossierCoverage, mexicoDay, reviewStudy, type DossierData } from "@/lib/aurora/dossier";
import { exportPdf, exportWord } from "@/lib/aurora/export-document";
import type { ProtocolRecord, SelectedDocument } from "@/lib/aurora/protocol";

const candidateId = "10000000-0000-4000-8000-000000000001";
const studyId = "20000000-0000-4000-8000-000000000002";
const date = new Date("2026-12-26T12:00:00Z");
const study: ProtocolRecord = { id: studyId, candidate_id: candidateId, type: "socioeconomico", status: "completado",
  responsible: "Responsable de prueba", provider: "Proveedor de prueba", consent_reference: "Folio autorizado de prueba",
  consent_date: "2026-12-24", completed_on: "2026-12-25", findings: "Resultado aportado de prueba; requiere cotejo.",
  source_reference: "Informe sintético E-001", updated_at: "2026-12-25T16:00:00Z" };
const doc: SelectedDocument = { id: "30000000-0000-4000-8000-000000000003", name: "informe-prueba.pdf", size_bytes: 100,
  mime_type: "application/pdf", updated_at: "2026-12-25T16:00:00Z", candidate_id: null, evaluation_id: studyId };
const dossier = (evaluations = [study], documents = [doc]): DossierData => ({
  candidate: { id: candidateId, full_name: "Persona sintética Muñoz", desired_role: "Puesto de prueba", notes: "NOTA INTERNA OMITIDA" },
  evaluations, documents, counts: { evaluations: evaluations.length, documents: documents.length },
});

describe("Revisión documental: presencia sin dictamen", () => {
  it("no trata un estudio vacío o solo marcado completado como respaldado", () => {
    const empty = reviewStudy({ id: studyId, type: "socioeconomico", status: "completado" }, [], "2026-12-26");
    expect(empty.missing).toHaveLength(7); expect(empty.readyForReview).toBe(false);
    expect(reviewStudy(study, [], "2026-12-26").missing.map(c => c.key)).toEqual(["attachment"]);
  });
  it("no confunde un archivo del candidato, de otro estudio o con doble vínculo con el informe", () => {
    for (const file of [{ ...doc, candidate_id: candidateId, evaluation_id: null }, { ...doc, evaluation_id: "other-study" }, { ...doc, candidate_id: candidateId }]) {
      expect(reviewStudy(study, [file], "2026-12-26").readyForReview).toBe(false);
    }
    expect(reviewStudy(study, [doc], "2026-12-26").readyForReview).toBe(true);
  });
  it("señala autorización futura, fecha previa a autorización y fechas inexistentes", () => {
    for (const patch of [{ consent_date: "2027-01-01" }, { completed_on: "2026-12-23" }, { completed_on: "2026-12-27" }, { consent_date: "2026-02-30" }]) {
      expect(reviewStudy({ ...study, ...patch }, [doc], "2026-12-26").readyForReview).toBe(false);
    }
  });
  it("exige instrumento para psicometría y estado concluido, sin interpretar el resultado", () => {
    expect(reviewStudy({ ...study, type: "psicometrico" }, [doc], "2026-12-26").missing.map(c => c.key)).toContain("instrument");
    expect(reviewStudy({ ...study, status: "en_proceso" }, [doc], "2026-12-26").readyForReview).toBe(false);
  });
  it("excluye cancelados del denominador y no exporta sus resultados como vigentes", () => {
    const result = buildDossier(dossier([{ ...study, status: "cancelado", findings: "RESULTADO CANCELADO" }]), date, "TEST-001");
    expect(result.body).toContain("Activos: 0. Cancelados: 1");
    expect(result.body).not.toContain("RESULTADO CANCELADO");
    expect(result.body).toContain("No hay estudios activos");
  });
  it("un expediente sin estudios ni documentos no representa una revisión completada", () => {
    const report = buildDossier(dossier([], []), date, "TEST-002");
    expect(report.body).toContain("No hay estudios activos");
    expect(report.body).toContain("No hay archivos vinculados");
    expect(report.draft).toBe(true);
  });
  it("mantiene folio, fuente, fecha y pendientes; excluye notas internas y no atribuye una verificación", () => {
    const report = buildDossier(dossier(), date, "TEST-003");
    expect(report.body).toContain("TEST-003"); expect(report.body).toContain(study.source_reference);
    expect(report.body).toContain(study.findings); expect(report.body).toContain("2026-12-26T12:00:00.000Z");
    expect(report.body).toContain(doc.id); expect(report.body).toContain("NO VERIFICADO");
    expect(report.body).toContain("Revisión humana pendiente"); expect(report.draft).toBe(true);
    expect(report.body).not.toContain("NOTA INTERNA OMITIDA"); expect(report.body).not.toContain("PROCEDE");
    expect(report.body).not.toContain("storage_path");
  });
  it("rechaza cortes parciales y documentos o estudios de otra persona", () => {
    const data = dossier();
    expect(dossierCoverage({ ...data, counts: { evaluations: 201, documents: 1 } })).toBe(false);
    expect(() => buildDossier({ ...data, counts: { evaluations: 1, documents: 201 } }, date, "TEST")).toThrow("parcial");
    expect(() => buildDossier(dossier([{ ...study, candidate_id: "other" }]), date, "TEST")).toThrow("no coinciden");
    expect(() => buildDossier(dossier([study], [{ ...doc, evaluation_id: "other" }]), date, "TEST")).toThrow("no coinciden");
    expect(() => buildDossier(dossier([study], [{ ...doc, candidate_id: "other", evaluation_id: null }]), date, "TEST")).toThrow("no coinciden");
  });
  it("calcula el día de corte en México, no con la zona del servidor", () => {
    expect(mexicoDay(new Date("2026-12-26T05:59:00Z"))).toBe("2026-12-25");
    expect(mexicoDay(new Date("2026-12-26T06:00:00Z"))).toBe("2026-12-26");
  });
  it("genera PDF paginado y Word editable con los resultados y las reservas documentales", async () => {
    const report = buildDossier(dossier(), date, "TEST-004");
    const pdf = await PDFDocument.load(await exportPdf(report));
    expect(pdf.getPageCount()).toBeGreaterThan(1); expect(pdf.getTitle()).toBe("Expediente documental de candidato");
    const zip = await JSZip.loadAsync(await exportWord(report));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("Persona sintética Muñoz"); expect(xml).toContain("BORRADOR");
    expect(xml).toContain("Informe sintético E-001"); expect(xml).toContain("NO VERIFICADO");
    expect(xml).not.toContain("NOTA INTERNA OMITIDA");
    expect(Object.keys(zip.files).some(name => /vbaProject|externalLink/.test(name))).toBe(false);
  });
});
