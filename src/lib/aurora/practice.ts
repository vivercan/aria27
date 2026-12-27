import { fields } from "./fields";
import { schemas, type Resource } from "./schema";
import { buildDossier, mexicoDay, type DossierData } from "./dossier";
import type { SelectedDocument } from "./protocol";
import { emptySocioeconomic, socioeconomicSections } from "./socioeconomic";
export type PracticeRow = { id: string; created_at: string; updated_at: string; [key: string]: unknown };
export type PracticeDocument = SelectedDocument & { person_id: string | null; category: string; file: Blob };
export type PracticeState = { records: Record<Resource, PracticeRow[]>; documents: PracticeDocument[] };
export const PRACTICE_NOTICE = "SIMULACIÓN · Datos ficticios. Sin validez para un expediente real.";
export const practiceFileText = `${PRACTICE_NOTICE}\nInforme de ejemplo AUR-SIM-01\nHecho simulado: se recibió documentación de prueba.\nPendiente: revisión humana y documentos reales autorizados.\nNo contiene una evaluación profesional ni una autorización real.\n`;
export function emptyPractice(): PracticeState {
  return { records: { vacancies: [], candidates: [], evaluations: [], people: [], cases: [], time_entries: [] }, documents: [] };
}
export function practiceExample(resource: Resource, state: PracticeState, now = new Date()): Record<string, unknown> {
  const day = mexicoDay(now);
  const intake = emptySocioeconomic();
  intake.purpose = "SIMULACIÓN · Ensayar captura y revisión documental. Sin investigación de una persona real.";
  intake.captured_on = day;
  for (const { key } of socioeconomicSections) intake.sections[key] = { status: "declarado", statement: "SIMULACIÓN · Información ficticia aportada para practicar este apartado.", source: "SIM-ENT-01 · Entrevista ficticia", checked_on: null };
  intake.discrepancies = "SIMULACIÓN · Todos los datos requieren revisión; no se cotejaron originales reales.";
  intake.follow_up = "Adjuntar el informe ficticio y practicar la descarga del expediente.";
  const examples: Record<Resource, Record<string, unknown>> = {
    vacancies: { title: "SIMULACIÓN · Auxiliar de logística", department: "Operaciones", location: "Ciudad de prueba", description: "Ejercicio de captura. Sin oferta de empleo real.", requirements: "Organización documental y seguimiento de actividades." },
    candidates: { full_name: "SIMULACIÓN · Candidato Alfa", email: "candidato.alfa@example.invalid", desired_role: "Auxiliar de logística", location: "Ciudad de prueba", vacancy_id: state.records.vacancies[0]?.id || "", source: "Formulario web · ejercicio ficticio", skills: "Organización documental", experience: "Trayectoria ficticia para practicar la captura.", notes: "Datos ficticios, no contactar." },
    evaluations: { candidate_id: state.records.candidates[0]?.id || "", type: "socioeconomico", status: "en_proceso", responsible: "Responsable de prueba", provider: "Proveedor ficticio", consent_reference: "SIM-AUT-01 · Referencia ficticia; no acredita consentimiento", consent_date: day, findings: "Ejercicio sin conclusiones reales. Falta adjuntar el informe de prueba.", socioeconomic: intake },
    people: { full_name: "SIMULACIÓN · Persona Alfa", position: "Auxiliar de logística", company: "Empresa ficticia", start_date: day, email: "persona.alfa@example.invalid", notes: "Solo práctica; no crea una relación laboral." },
    time_entries: { person_id: state.records.people[0]?.id || "", work_date: day, start_time: "08:00", end_time: "17:00", break_minutes: 60, notes: "Registro manual ficticio; no acredita asistencia física." },
    cases: { title: "SIMULACIÓN · Aclaración de jornada", person_id: state.records.people[0]?.id || "", category: "incidencia", responsible: "Responsable de prueba", due_date: day, facts: "Ejercicio: la persona solicita aclarar una hora de salida.", resolution: "Pendiente de revisión; ningún hecho corresponde a una persona real." },
  };
  return examples[resource];
}
export function savePractice(state: PracticeState, resource: Resource, values: Record<string, unknown>, now = new Date(), editingId?: string): { state: PracticeState; row: PracticeRow } {
  const parsed = schemas[resource].safeParse(values);
  if (!parsed.success) throw new Error(parsed.error.issues.map(issue => `${fields[resource].find(field => field.key === issue.path[0])?.label || String(issue.path[0] ?? "Registro")}: ${issue.message}`).join(" · "));
  const data = parsed.data as Record<string, unknown>;
  for (const field of fields[resource].filter(field => field.relation)) {
    if (data[field.key] && !state.records[field.relation!].some(row => row.id === data[field.key])) throw new Error(`Selecciona un registro de esta práctica: ${field.label}`);
  }
  const previous = editingId ? state.records[resource].find(row => row.id === editingId) : undefined;
  if (editingId && !previous) throw new Error("El registro ya no está en esta práctica");
  if (resource === "time_entries" && previous && !String(data.correction_reason || "").trim()) throw new Error("Indica el motivo de la corrección de jornada");
  if (state.records[resource].length >= 50 && !previous) throw new Error("La práctica admite hasta 50 registros por módulo. Vacíala para comenzar otra.");
  const row: PracticeRow = { ...data, id: previous?.id || crypto.randomUUID(), created_at: previous?.created_at || now.toISOString(), updated_at: now.toISOString() };
  const items = previous ? state.records[resource].map(item => item.id === previous.id ? row : item) : [...state.records[resource], row];
  return { state: { ...state, records: { ...state.records, [resource]: items } }, row };
}
export function practiceDossier(state: PracticeState, candidateId: string): DossierData | null {
  const candidate = state.records.candidates.find(row => row.id === candidateId);
  if (!candidate) return null;
  const evaluations = state.records.evaluations.filter(row => row.candidate_id === candidateId);
  const documents = state.documents.filter(doc => doc.candidate_id === candidateId || evaluations.some(study => study.id === doc.evaluation_id));
  return { candidate, evaluations, documents, counts: { evaluations: evaluations.length, documents: documents.length } };
}
export function practiceExport(state: PracticeState, candidateId: string, now = new Date()) {
  const data = practiceDossier(state, candidateId);
  if (!data) throw new Error("Primero captura un candidato ficticio");
  const document = buildDossier(data, now, `SIM-${crypto.randomUUID()}`);
  return { ...document, title: "SIMULACIÓN · Expediente documental", scope: "Práctica con datos ficticios", review: PRACTICE_NOTICE, body: PRACTICE_NOTICE + "\n\n" + document.body, source: "Ejercicio local del navegador; no consulta registros de producción." };
}
const types: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "text/plain": "txt", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx" };
export async function attachPractice(state: PracticeState, file: File, target: "candidate_id" | "evaluation_id" | "person_id", recordId: string, category: string, now = new Date()): Promise<PracticeState> {
  const resource = target === "candidate_id" ? "candidates" : target === "evaluation_id" ? "evaluations" : "people";
  if (!state.records[resource].some(row => row.id === recordId)) throw new Error("Selecciona un expediente de esta práctica");
  if (!file.size || file.size > 4 * 1024 * 1024 || !types[file.type]) throw new Error("Usa PDF, JPG, PNG, TXT o DOCX de hasta 4 MB");
  if (state.documents.length >= 20) throw new Error("La práctica admite hasta 20 archivos. Vacíala para comenzar otra.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const starts = (signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  const valid = file.type === "text/plain" ? !bytes.includes(0) : file.type === "application/pdf" ? starts([37,80,68,70,45]) : file.type === "image/png" ? starts([137,80,78,71,13,10,26,10]) : file.type === "image/jpeg" ? starts([255,216]) : starts([80,75]);
  if (!valid) throw new Error("El contenido no coincide con el tipo de archivo");
  const doc: PracticeDocument = { id: crypto.randomUUID(), name: file.name.replace(/[\x00-\x1f\\/]/g, "_").slice(0,180), mime_type: file.type, size_bytes: file.size, updated_at: now.toISOString(), candidate_id: null, person_id: null, evaluation_id: null, [target]: recordId, category: category.trim().slice(0,100), file };
  return { ...state, documents: [...state.documents, doc] };
}
