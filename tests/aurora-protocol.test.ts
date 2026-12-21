import { describe, expect, it } from "vitest";
import { buildMailText, communicationSchema, validateSelection, initialMail, providerStatus, type SelectedDocument } from "@/lib/aurora/protocol";
import { emptyWorkspace } from "@/lib/aurora/workspace";
const candidateId = "10000000-0000-4000-8000-000000000001", studyId = "20000000-0000-4000-8000-000000000002", docId = "30000000-0000-4000-8000-000000000003";
const base = { id: "40000000-0000-4000-8000-000000000004", candidate_id: candidateId, kind: "request_info", recipient: "candidate@example.invalid", subject: "Información", body: "Comparte tu CV", responsible: "Responsable de prueba" };
const doc: SelectedDocument = { id: docId, candidate_id: candidateId, evaluation_id: null, name: "cv.pdf", updated_at: "2026-12-20T12:00:00Z", size_bytes: 100, mime_type: "application/pdf" };
describe("Protocolo de candidatos", () => {
  it("requiere autorización para compartir ficha, documentos o estudios", () => {
    expect(communicationSchema.safeParse(base).success).toBe(true);
    for (const extra of [{ kind: "dossier" }, { document_ids: [docId] }, { include_profile: true }, { evaluation_ids: [studyId] }]) expect(communicationSchema.safeParse({ ...base, ...extra }).success).toBe(false);
    expect(communicationSchema.safeParse({ ...base, kind: "dossier", consent_reference: "Autorización para este destinatario", consent_date: "2026-12-20" }).success).toBe(true);
  });
  it("rechaza destinatarios múltiples, cabeceras inyectadas, duplicados y metadatos", () => {
    for (const extra of [{ recipient: "a@example.invalid,b@example.invalid" }, { subject: "Tema\nBcc: otra@example.invalid" }, { created_by: "otra cuenta" }, { document_ids: [docId, docId] }]) expect(communicationSchema.safeParse({ ...base, ...extra }).success).toBe(false);
  });
  it("solo permite documentos del candidato o sus evaluaciones", () => {
    expect(() => validateSelection(candidateId, [docId], [doc], [])).not.toThrow();
    expect(() => validateSelection(candidateId, [docId], [{ ...doc, candidate_id: null, evaluation_id: studyId }], [{ id: studyId, candidate_id: candidateId }])).not.toThrow();
    expect(() => validateSelection(candidateId, [docId], [{ ...doc, candidate_id: studyId }], [])).toThrow();
    expect(() => validateSelection(candidateId, [docId], [{ ...doc, candidate_id: null, evaluation_id: studyId }], [{ id: studyId, candidate_id: "other" }])).toThrow();
    expect(() => validateSelection(candidateId, [docId], [], [])).toThrow();
    expect(() => validateSelection(candidateId, [docId], [{ ...doc, size_bytes: 9 * 1024 * 1024 }], [])).toThrow();
  });
  it("no convierte solicitudes en resultados ni incluye notas privadas automáticamente", () => {
    const input = communicationSchema.parse({ ...base, kind: "request_study", evaluation_ids: [studyId], consent_reference: "Autorización", consent_date: "2026-12-20" });
    const study = { id: studyId, candidate_id: candidateId, type: "psicometrico", status: "pendiente", findings: "Nota reservada", responsible: "Profesional" };
    const candidate = { id: candidateId, full_name: "Persona", notes: "Nota interna reservada" };
    const text = buildMailText(input, candidate, [study]);
    expect(text).toContain("ESTUDIO SOLICITADO"); expect(text).not.toContain("Nota reservada"); expect(text).not.toContain("Nota interna");
    expect(() => buildMailText({ ...input, kind: "dossier" }, candidate, [study])).toThrow();
    expect(() => buildMailText(input, candidate, [{ ...study, candidate_id: "other" }])).toThrow();
  });
  it("usa exclusivamente el destinatario configurado y distingue aceptación de entrega", () => {
    const settings = { ...emptyWorkspace(), study_provider_email: "provider@example.invalid" };
    expect(initialMail("request_study", { id: candidateId, email: "candidate@example.invalid" }, settings).recipient).toBe("provider@example.invalid");
    expect(providerStatus("sent")).toBe("accepted"); expect(providerStatus("delivered")).toBe("delivered"); expect(providerStatus("bounced")).toBe("bounced");
  });
});
