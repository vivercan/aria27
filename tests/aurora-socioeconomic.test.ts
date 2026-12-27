import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { emptySocioeconomic, socioeconomicLines, socioeconomicPending, socioeconomicSchema, socioeconomicSections } from "@/lib/aurora/socioeconomic";
import { schemas } from "@/lib/aurora/schema";
import { buildDossier, reviewStudy } from "@/lib/aurora/dossier";
import { buildMailText, communicationSchema } from "@/lib/aurora/protocol";
import { exportPdf, exportWord } from "@/lib/aurora/export-document";
import { initialCaptureValues } from "@/components/aurora/AuroraCaptureFields";
import { emptyPractice, practiceExample, practiceExport, savePractice } from "@/lib/aurora/practice";

const now = new Date("2026-12-26T16:00:00Z");
const candidateId = "10000000-0000-4000-8000-000000000001", studyId = "20000000-0000-4000-8000-000000000002";
const base = { candidate_id: candidateId, type: "socioeconomico", responsible: "Responsable ficticio", consent_date: "2026-12-24", consent_reference: "SIM-AUT-01" };
const completion = { status: "completado", completed_on: "2026-12-26", findings: "Informe ficticio para revisión", source_reference: "SIM-INF-01" };
function completeIntake() {
  const value = emptySocioeconomic(); value.purpose = "SIMULACIÓN · Revisión documental autorizada"; value.captured_on = "2026-12-25";
  for (const { key } of socioeconomicSections) value.sections[key] = { status: "declarado", statement: `Dato ficticio ${key}`, source: "Entrevista ficticia SIM-01", checked_on: null };
  value.sections.income = { status: "no_aplica", statement: "Fuera del alcance de esta prueba", source: "", checked_on: null };
  value.reviewer_notes = "Hipótesis ficticia, separada de los datos aportados";
  return value;
}
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(now); });
afterEach(() => vi.useRealTimers());

describe("Captura socioeconómica con fuentes y conservación de registros anteriores", () => {
  it("inicia como captura incompleta, sin fuentes ni cotejos inventados", () => {
    const value = emptySocioeconomic();
    expect(socioeconomicPending(value)).toHaveLength(10);
    expect(Object.values(value.sections).every(section => section.status === "pendiente" && !section.source)).toBe(true);
    expect(socioeconomicSchema.safeParse(value).success).toBe(true);
  });
  it.each(["declarado", "cotejado"] as const)("exige fuente para %s y exige fecha para cotejo", status => {
    const value = completeIntake(); value.sections.identity = { status, statement: "Dato aportado", source: "", checked_on: null };
    expect(socioeconomicSchema.safeParse(value).success).toBe(false);
    value.sections.identity.source = "SIM-ID-01";
    expect(socioeconomicSchema.safeParse(value).success).toBe(status === "declarado");
    value.sections.identity.checked_on = "2026-12-25";
    expect(socioeconomicSchema.safeParse(value).success).toBe(true);
  });
  it("exige un motivo para excluir una sección y nunca la rellena con ceros", () => {
    const value = completeIntake(); value.sections.income.statement = "";
    expect(socioeconomicSchema.safeParse(value).success).toBe(false);
    value.sections.income.statement = "No forma parte del alcance autorizado";
    expect(socioeconomicSchema.safeParse(value).success).toBe(true);
  });
  it("rechaza versiones, secciones desconocidas, fechas imposibles y texto excesivo", () => {
    const value = completeIntake();
    for (const patch of [{ version: 2 }, { score: 100 }, { purpose: "x".repeat(1001) }, { captured_on: "2026-02-30" }, { sections: { ...value.sections, secret: {} } }])
      expect(socioeconomicSchema.safeParse({ ...value, ...patch }).success).toBe(false);
  });
  it("conserva compatibilidad: omitir el campo no solicita borrar un cuestionario existente", () => {
    const parsed = schemas.evaluations.parse({ ...base, ...completion });
    expect(Object.hasOwn(parsed, "socioeconomic")).toBe(false);
    expect(schemas.evaluations.parse({ ...base, socioeconomic: null }).socioeconomic).toBeNull();
  });
  it("permite guardar borradores, pero impide completarlos con apartados pendientes", () => {
    expect(schemas.evaluations.safeParse({ ...base, socioeconomic: emptySocioeconomic() }).success).toBe(true);
    expect(schemas.evaluations.safeParse({ ...base, ...completion, socioeconomic: emptySocioeconomic() }).success).toBe(false);
    expect(schemas.evaluations.safeParse({ ...base, ...completion, socioeconomic: completeIntake() }).success).toBe(true);
  });
  it("impide trasladar el cuestionario a una prueba de otro tipo", () => {
    expect(schemas.evaluations.safeParse({ ...base, type: "psicometrico", socioeconomic: completeIntake() }).success).toBe(false);
  });
  it("rechaza captura y cotejo anteriores a autorización o posteriores al día de México", () => {
    for (const badDate of ["2026-12-23", "2026-12-27"]) {
      const value = completeIntake(); value.captured_on = badDate;
      expect(schemas.evaluations.safeParse({ ...base, socioeconomic: value }).success).toBe(false);
      value.captured_on = "2026-12-25"; value.sections.identity.checked_on = badDate;
      expect(schemas.evaluations.safeParse({ ...base, socioeconomic: value }).success).toBe(false);
    }
  });
  it("impide fechar la aplicación antes de capturar el cuestionario", () => {
    expect(schemas.evaluations.safeParse({ ...base, ...completion, completed_on: "2026-12-24", socioeconomic: completeIntake() }).success).toBe(false);
  });
  it("reabre la captura conservando sus datos estructurados y usa null en registros antiguos", () => {
    const value = completeIntake();
    expect(initialCaptureValues("evaluations", { ...base, socioeconomic: value }).socioeconomic).toEqual(value);
    expect(initialCaptureValues("evaluations", base).socioeconomic).toBeNull();
  });
  it("conserva fuentes y observaciones en la práctica al corregir y exportar", () => {
    const c = savePractice(emptyPractice(), "candidates", { full_name: "SIMULACIÓN · Alfa" }, now);
    const values = { ...practiceExample("evaluations", c.state, now), ...completion };
    const s = savePractice(c.state, "evaluations", values, now);
    const edited = savePractice(s.state, "evaluations", { ...values, findings: "Corrección ficticia" }, now, s.row.id);
    expect(edited.state.records.evaluations).toHaveLength(1);
    expect(edited.row.socioeconomic).toEqual(s.row.socioeconomic);
    const report = practiceExport(edited.state, c.row.id, now);
    expect(report.body).toContain("CUESTIONARIO SOCIOECONÓMICO");
    expect(report.body).toContain("SIM-ENT-01"); expect(report.body).toContain("SIMULACIÓN");
  });
});

describe("Expediente y comunicaciones de captura estructurada", () => {
  const data = (cancelled = false) => ({ candidate: { id: candidateId, full_name: "SIMULACIÓN · Alfa" },
    evaluations: [{ id: studyId, ...base, ...completion, socioeconomic: completeIntake(), ...(cancelled ? { status: "cancelado" } : {}) }], documents: [], counts: { evaluations: 1, documents: 0 } });
  it("no atribuye verificación independiente ni recomendación de contratación", () => {
    const report = buildDossier(data(), now, "SIM-TEST");
    expect(report.body).toContain("Declarado · sin cotejo"); expect(report.body).toContain("No aplica · explicar motivo");
    expect(report.body).toContain("INTERPRETACIONES SEPARADAS"); expect(report.body).toContain("Hipótesis ficticia");
    expect(report.body).not.toContain("PROCEDE"); expect(report.draft).toBe(true);
    expect(reviewStudy(data().evaluations[0], [], "2026-12-26").readyForReview).toBe(false);
  });
  it("excluye del informe el cuestionario de un estudio cancelado", () => {
    const report = buildDossier(data(true), now, "SIM-CANCEL");
    expect(report.body).not.toContain("Dato ficticio identity"); expect(report.body).not.toContain("Hipótesis ficticia");
  });
  it("rechaza exportar datos corruptos en vez de ocultar una parte del expediente", () => {
    expect(() => socioeconomicLines({ version: 8 })).toThrow("datos inválidos");
    expect(socioeconomicLines(null)).toEqual([]); expect(socioeconomicLines(undefined)).toEqual([]);
  });
  it("incluye todas las secciones en PDF y Word reales", async () => {
    const report = buildDossier(data(), now, "SIM-EXPORT");
    for (const { title } of socioeconomicSections) expect(report.body).toContain(title.toUpperCase());
    expect((await PDFDocument.load(await exportPdf(report))).getPageCount()).toBeGreaterThan(2);
    const zip = await JSZip.loadAsync(await exportWord(report));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("CUESTIONARIO SOCIOECONÓMICO"); expect(xml).toContain("Entrevista ficticia SIM-01"); expect(xml).toContain("BORRADOR");
  });
  it("solo incluye el cuestionario en el borrador cuando se selecciona ese estudio como resultado", () => {
    const candidate = data().candidate, study = data().evaluations[0];
    const input = communicationSchema.parse({ id: crypto.randomUUID(), candidate_id: candidateId, kind: "dossier", recipient: "prueba@example.invalid", subject: "SIMULACIÓN", body: "Revisar", responsible: "Responsable ficticio", consent_reference: "SIM-AUT-ENV", consent_date: "2026-12-24", evaluation_ids: [studyId] });
    expect(buildMailText(input, candidate, [study])).toContain("Dato ficticio identity");
    expect(buildMailText({ ...input, kind: "request_study" }, candidate, [study])).not.toContain("Dato ficticio identity");
    expect(buildMailText({ ...input, evaluation_ids: [] }, candidate, [])).not.toContain("Dato ficticio identity");
  });
});
