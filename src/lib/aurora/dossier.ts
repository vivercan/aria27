import { z } from "zod";
import { labels } from "./fields";
import type { ExportDocument } from "./export-document";
import type { ProtocolRecord, SelectedDocument } from "./protocol";
import { socioeconomicLines, socioeconomicPending, socioeconomicSchema } from "./socioeconomic";

export type DossierData = {
  candidate: ProtocolRecord;
  evaluations: ProtocolRecord[];
  documents: SelectedDocument[];
  counts: { evaluations: number; documents: number };
};
export type DocumentaryCheck = { key: string; label: string; present: boolean };
const value = (v: unknown) => typeof v === "string" ? v.trim() : "";
const text = (v: unknown) => value(v) || "SIN REGISTRAR";
const label = (v: unknown) => labels[value(v)] || text(v);
const validDate = (v: unknown) => z.iso.date().safeParse(v).success;
export const mexicoDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

/** Presence checks only: neither an attachment nor a typed reference verifies its contents. */
export function reviewStudy(study: ProtocolRecord, documents: SelectedDocument[], day: string) {
  const linked = documents.filter(d => d.evaluation_id === study.id && !d.candidate_id);
  const consentDate = value(study.consent_date), completedDate = value(study.completed_on);
  const checks: DocumentaryCheck[] = [
    { key: "responsible", label: "Responsable registrado", present: !!value(study.responsible) },
    { key: "provider", label: "Proveedor o profesional registrado", present: !!value(study.provider) },
    { key: "consent", label: "Referencia y fecha de autorización", present: !!value(study.consent_reference) && validDate(consentDate) && consentDate <= day },
    ...(study.type === "psicometrico" ? [{ key: "instrument", label: "Instrumento o prueba identificada", present: !!value(study.instrument) }] : []),
    { key: "completed_on", label: "Fecha de aplicación coherente", present: validDate(completedDate) && validDate(consentDate) && completedDate >= consentDate && completedDate <= day },
    { key: "findings", label: "Resultado aportado por el responsable", present: !!value(study.findings) },
    { key: "source_reference", label: "Informe, folio o fuente identificada", present: !!value(study.source_reference) },
    { key: "attachment", label: "Archivo vinculado directamente al estudio", present: linked.length > 0 },
  ];
  const cancelled = study.status === "cancelado";
  if (study.socioeconomic != null) {
    const intake = socioeconomicSchema.safeParse(study.socioeconomic);
    checks.push({ key: "socioeconomic", label: "Apartados socioeconómicos registrados con fuente o motivo de exclusión", present: intake.success && socioeconomicPending(intake.data).length === 0 });
  }
  return { id: study.id, title: label(study.type), status: label(study.status), cancelled, checks, linked,
    missing: cancelled ? [] : checks.filter(check => !check.present),
    readyForReview: !cancelled && study.status === "completado" && checks.every(check => check.present) };
}

export function dossierCoverage(data: DossierData) {
  return Number.isInteger(data.counts.evaluations) && Number.isInteger(data.counts.documents)
    && data.counts.evaluations === data.evaluations.length && data.counts.documents === data.documents.length;
}

export function buildDossier(data: DossierData, capturedAt: Date, folio: string): ExportDocument {
  if (!dossierCoverage(data)) throw new Error("El expediente supera los registros cargados. No se exportó un informe parcial.");
  const ownStudies = new Set(data.evaluations.map(study => study.id));
  if (data.evaluations.some(study => study.candidate_id !== data.candidate.id)
    || data.documents.some(doc => doc.candidate_id ? doc.candidate_id !== data.candidate.id || !!doc.evaluation_id : !doc.evaluation_id || !ownStudies.has(doc.evaluation_id))) {
    throw new Error("Las referencias del expediente no coinciden con el candidato.");
  }
  const day = mexicoDay(capturedAt);
  const reviews = data.evaluations.map(study => reviewStudy(study, data.documents, day));
  const active = reviews.filter(review => !review.cancelled);
  const ready = active.filter(review => review.readyForReview).length;
  const body = [
    `Folio de exportación: ${folio}`,
    `Corte de consulta: ${capturedAt.toISOString()} (UTC) · Día en México: ${day}`,
    "1. RESUMEN DOCUMENTAL",
    `Estudios registrados: ${reviews.length}. Activos: ${active.length}. Cancelados: ${reviews.length - active.length}.`,
    `Con campos y archivo presentes para revisión: ${ready} de ${active.length}. Documentos vinculados: ${data.documents.length}.`,
    active.length ? "La presencia de campos y archivos no acredita autenticidad ni veracidad. Revisión humana pendiente." : "No hay estudios activos. El expediente no contiene un estudio terminado verificable.",
    "2. IDENTIFICACIÓN REGISTRADA",
    `ID interno del candidato: ${data.candidate.id}`,
    `Nombre: ${text(data.candidate.full_name)}`,
    `Puesto: ${text(data.candidate.desired_role)}`,
    `Ubicación declarada: ${text(data.candidate.location)}`,
    "Identidad y desambiguación: NO VERIFICADAS por este informe. El ID interno distingue registros, no acredita identidad oficial.",
    "3. ESTUDIOS Y FUENTES REGISTRADAS",
  ];
  if (!reviews.length) body.push("No hay estudios registrados.");
  for (const [index, review] of reviews.entries()) {
    const study = data.evaluations[index];
    body.push("", `${index + 1}. ${review.title} · ID: ${study.id}`, `Estado registrado: ${review.status}`,
      `Responsable: ${text(study.responsible)}`, `Proveedor o profesional: ${text(study.provider)}`,
      `Instrumento: ${text(study.instrument)}`, `Autorización, referencia aportada: ${text(study.consent_reference)}`,
      `Fecha de autorización: ${text(study.consent_date)}`, `Fecha de aplicación: ${text(study.completed_on)}`,
      `Fuente o folio del resultado: ${text(study.source_reference)}`, `Última modificación del registro: ${text(study.updated_at)}`);
    if (review.cancelled) {
      body.push("Estudio cancelado; se conserva su referencia. No se presenta como resultado vigente.");
      continue;
    }
    body.push("Contenido aportado por el responsable · NO VERIFICADO de manera independiente:", text(study.findings),
      ...socioeconomicLines(study.socioeconomic),
      "Comprobación de presencia documental:", ...review.checks.map(check => `${check.present ? "REGISTRADO" : "PENDIENTE"}: ${check.label}`),
      review.readyForReview ? "Campos y archivo presentes. Pendiente de revisión humana del contenido." : "Conserva pendientes; no se declara concluida la revisión.");
  }
  body.push("", "4. ÍNDICE DE DOCUMENTOS APORTADOS", "Se relacionan los archivos privados. Este informe no incorpora sus bytes ni verifica su contenido.");
  if (!data.documents.length) body.push("No hay archivos vinculados al candidato ni a sus estudios.");
  for (const doc of data.documents) body.push(`${doc.name} · ID: ${doc.id}`, `Vínculo: ${doc.evaluation_id ? "estudio " + doc.evaluation_id : "candidato " + data.candidate.id} · ${doc.mime_type} · ${doc.size_bytes} bytes · Actualización: ${text(doc.updated_at)}`);
  body.push("", "5. PENDIENTES PARA LA REVISIÓN");
  if (!active.length) body.push("Definir y registrar el estudio pertinente, su alcance y autorización.");
  for (const review of active) {
    if (review.status !== labels.completado) body.push(`${review.title} (${review.id}): estado registrado ${review.status}.`);
    for (const check of review.missing) body.push(`${review.title} (${review.id}): ${check.label}.`);
  }
  body.push("Revisar originales, identidad, alcance de autorización, fuentes y contenido con la persona responsable.",
    "6. ALCANCE Y TRAZABILIDAD",
    "El corte usa exclusivamente los registros y metadatos aportados a Aurora. No ejecuta búsquedas externas ni consultas de crédito, antecedentes o psicometría.",
    "Los resultados se transcriben como fueron registrados; el sistema no los convierte en hechos comprobados ni separa automáticamente hechos e inferencias dentro de ese texto.",
    "No emite una recomendación de contratación, dictamen socioeconómico ni monto de crédito. La revisión y las decisiones corresponden al equipo responsable.",
    "Las notas internas del candidato y el historial de correos no se incluyen. Descargar este informe no lo envía a terceros ni modifica el estado de los estudios.");
  return { title: "Expediente documental de candidato", body: body.join("\n"), draft: true,
    scope: "Recursos Humanos · uso interno", review: "Corte documental pendiente de revisión humana. No constituye un estudio socioeconómico verificado.",
    source: `Registro interno Aurora: candidato ${data.candidate.id}. Fuentes aportadas y archivos relacionados en secciones 3 y 4.` };
}
