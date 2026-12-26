import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { emptyPractice, savePractice, practiceExample, attachPractice, practiceDossier, practiceExport, practiceFileText } from "@/lib/aurora/practice";
import { reviewStudy } from "@/lib/aurora/dossier";
import { exportPdf, exportWordBlob } from "@/lib/aurora/export-document";
const now = new Date("2026-12-26T16:00:00Z");
function candidate() { const initial = emptyPractice(); return savePractice(initial, "candidates", practiceExample("candidates", initial, now), now); }
function study() {
  const c = candidate();
  const s = savePractice(c.state, "evaluations", { ...practiceExample("evaluations", c.state, now), status: "completado", completed_on: "2026-12-26", findings: "Resultado ficticio, no evaluado.", source_reference: "SIM-INF-01" }, now);
  return { ...s, candidateId: c.row.id };
}
describe("Aurora isolated capture practice", () => {
  it("starts empty and keeps independent practices isolated", () => {
    const a = candidate(); const b = emptyPractice();
    expect(a.state.records.candidates).toHaveLength(1);
    expect(b.records.candidates).toEqual([]); expect(b.documents).toEqual([]);
    expect(a.row.email).toBe("candidato.alfa@example.invalid");
  });
  it("uses the production validation for invalid candidate data and extra fields", () => {
    const s = emptyPractice();
    expect(() => savePractice(s, "candidates", { full_name: "", email: "no-correo" }, now)).toThrow("Nombre completo");
    expect(() => savePractice(s, "candidates", { full_name: "Ficticio", is_admin: true }, now)).toThrow();
  });
  it("rejects a relation outside this practice even when it is a valid UUID", () => {
    expect(() => savePractice(emptyPractice(), "evaluations", { ...practiceExample("evaluations", emptyPractice(), now), candidate_id: crypto.randomUUID() }, now)).toThrow("Selecciona un registro");
  });
  it("does not allow a complete psychometric study without result/source/instrument", () => {
    const c = candidate();
    expect(() => savePractice(c.state, "evaluations", { ...practiceExample("evaluations", c.state, now), type: "psicometrico", status: "completado" }, now)).toThrow("Instrumento");
  });
  it("rejects a completion earlier than consent", () => {
    const s = study();
    expect(() => savePractice(s.state, "evaluations", { ...practiceExample("evaluations", s.state, now), completed_on: "2026-12-25" }, now)).toThrow("posterior");
  });
  it("requires a linked actual file before a study has all presence checks", async () => {
    const s = study();
    expect(reviewStudy(s.row, [], "2026-12-26").readyForReview).toBe(false);
    const next = await attachPractice(s.state, new File([practiceFileText], "SIM.txt", { type: "text/plain" }), "evaluation_id", s.row.id, "Informe ficticio", now);
    const data = practiceDossier(next, s.candidateId)!;
    expect(reviewStudy(s.row, data.documents, "2026-12-26").readyForReview).toBe(true);
    expect(await next.documents[0].file.text()).toBe(practiceFileText);
    expect(next.documents[0].candidate_id).toBeNull();
  });
  it("keeps another candidate's attachment out of the dossier", async () => {
    const s = study(); const other = savePractice(s.state, "candidates", { full_name: "SIMULACIÓN · Beta" }, now);
    const next = await attachPractice(other.state, new File([practiceFileText], "SIM.txt", { type: "text/plain" }), "candidate_id", other.row.id, "CV", now);
    expect(practiceDossier(next, s.candidateId)?.documents).toHaveLength(0);
    expect(practiceDossier(next, other.row.id)?.documents).toHaveLength(1);
  });
  it("rejects absent targets, unsupported, empty, oversized and mismatched files", async () => {
    const c = candidate();
    await expect(attachPractice(c.state, new File(["test"], "x.txt", { type: "text/plain" }), "candidate_id", crypto.randomUUID(), "")).rejects.toThrow("Selecciona");
    for (const file of [new File([], "empty.txt", {type:"text/plain"}), new File(["bad"], "x.exe", {type:"application/x-msdownload"}), new File([new Uint8Array(4*1024*1024+1)], "large.pdf", {type:"application/pdf"})]) await expect(attachPractice(c.state, file, "candidate_id", c.row.id, "")).rejects.toThrow("hasta 4 MB");
    await expect(attachPractice(c.state, new File(["not pdf"], "x.pdf", {type:"application/pdf"}), "candidate_id", c.row.id, "")).rejects.toThrow("contenido");
  });
  it("edits the same row without duplicating and requires a time correction reason", () => {
    const p = savePractice(emptyPractice(), "people", practiceExample("people", emptyPractice(), now), now);
    const time = savePractice(p.state, "time_entries", practiceExample("time_entries", p.state, now), now);
    expect(() => savePractice(time.state, "time_entries", { ...practiceExample("time_entries", time.state, now), end_time: "18:00" }, now, time.row.id)).toThrow("motivo");
    const fixed = savePractice(time.state, "time_entries", { ...practiceExample("time_entries", time.state, now), end_time: "18:00", correction_reason: "Aclaración ficticia" }, now, time.row.id);
    expect(fixed.state.records.time_entries).toHaveLength(1); expect(fixed.row.end_time).toBe("18:00");
    expect(time.state.records.time_entries[0].end_time).toBe("17:00");
  });
  it("captures a case through the same schema and preserves its link to a person", () => {
    const p = savePractice(emptyPractice(), "people", practiceExample("people", emptyPractice(), now), now);
    const c = savePractice(p.state, "cases", practiceExample("cases", p.state, now), now);
    expect(c.row.person_id).toBe(p.row.id); expect(c.row.status).toBe("abierto");
  });
  it("exports real PDF and Word blobs with explicit simulation and draft markers", async () => {
    const s = study(); const document = practiceExport(s.state, s.candidateId, now);
    expect(document.title).toContain("SIMULACIÓN"); expect(document.draft).toBe(true);
    expect(document.body).toContain("Datos ficticios"); expect(document.body).toContain("PENDIENTE: Archivo");
    const pdf = await exportPdf(document); expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(0);
    const word = await exportWordBlob(document); const bytes = new Uint8Array(await word.arrayBuffer());
    expect([...bytes.slice(0,2)]).toEqual([80,75]); expect(word.size).toBeGreaterThan(1000);
  });
  it("clearing drops every record and attachment; an old candidate cannot be exported", async () => {
    const c = candidate(); const populated = await attachPractice(c.state, new File([practiceFileText], "SIM.txt", {type:"text/plain"}), "candidate_id", c.row.id, "", now);
    expect(populated.documents).toHaveLength(1);
    const cleared = emptyPractice();
    expect(Object.values(cleared.records).flat()).toEqual([]); expect(cleared.documents).toEqual([]);
    expect(practiceDossier(cleared, c.row.id)).toBeNull(); expect(() => practiceExport(cleared, c.row.id, now)).toThrow("Primero captura");
  });
});
