import { z } from "zod";

export const socioeconomicSections = [
  { key: "identity", title: "Identidad y contacto", hint: "Registra el cotejo pertinente y su referencia. Evita copiar identificaciones completas en este texto." },
  { key: "residence", title: "Residencia y traslado", hint: "Información aportada para el propósito autorizado. No infieras nivel de vida a partir de la zona." },
  { key: "experience", title: "Trayectoria laboral", hint: "Puestos, periodos y funciones aportados; distingue las fechas pendientes de confirmar." },
  { key: "education", title: "Formación y acreditaciones", hint: "Conocimientos y documentos relacionados con el puesto." },
  { key: "income", title: "Ingresos documentados o declarados", hint: "Solo si corresponde al alcance autorizado. Identifica periodo y comprobante; no registres números de cuenta." },
  { key: "expenses", title: "Egresos y compromisos declarados", hint: "Solo información pertinente aportada por el titular. No constituye una consulta crediticia." },
  { key: "references", title: "Referencias autorizadas", hint: "Registra el resultado y la fecha de una referencia ya recabada. Este formulario no contacta personas." },
  { key: "documents", title: "Documentación y aclaraciones", hint: "Relaciona los originales cotejados y las diferencias por aclarar. Adjunta el respaldo al estudio." },
] as const;
export type SocioeconomicSectionKey = typeof socioeconomicSections[number]["key"];
export const evidenceStatuses = {
  pendiente: "Pendiente de captura",
  declarado: "Declarado · sin cotejo",
  cotejado: "Cotejado por el responsable",
  no_aplica: "No aplica · explicar motivo",
} as const;
export const captureMethods = {
  entrevista: "Entrevista",
  remota: "Entrevista remota",
  visita: "Visita autorizada",
  documentos: "Revisión documental",
  proveedor: "Informe de proveedor",
} as const;
const text = (max: number) => z.string().trim().max(max).default("");
const day = z.union([z.iso.date(), z.literal(""), z.null()]).transform(value => value || null).default(null);
const section = z.object({
  status: z.enum(["pendiente", "declarado", "cotejado", "no_aplica"]).default("pendiente"),
  statement: text(2400), source: text(800), checked_on: day,
}).strict().superRefine((value, ctx) => {
  if (value.status !== "pendiente" && !value.statement) ctx.addIssue({ code: "custom", path: ["statement"], message: "Registra el dato o el motivo por el que no aplica" });
  if (["declarado", "cotejado"].includes(value.status) && !value.source) ctx.addIssue({ code: "custom", path: ["source"], message: "Identifica de dónde procede la información" });
  if (value.status === "cotejado" && !value.checked_on) ctx.addIssue({ code: "custom", path: ["checked_on"], message: "Registra la fecha del cotejo" });
});
export const socioeconomicSchema = z.object({
  version: z.literal(1), purpose: text(1000), method: z.enum(["entrevista", "remota", "visita", "documentos", "proveedor"]),
  captured_on: day,
  sections: z.object({ identity: section, residence: section, experience: section, education: section,
    income: section, expenses: section, references: section, documents: section }).strict(),
  discrepancies: text(3000), follow_up: text(3000), reviewer_notes: text(3000),
}).strict();
export type SocioeconomicIntake = z.infer<typeof socioeconomicSchema>;
export function emptySocioeconomic(): SocioeconomicIntake {
  return socioeconomicSchema.parse({ version: 1, purpose: "", method: "entrevista", captured_on: null,
    sections: Object.fromEntries(socioeconomicSections.map(({ key }) => [key, {}])) });
}
/** Documentary completeness only. A reported check never becomes an independent verification. */
export function socioeconomicPending(value: SocioeconomicIntake) {
  const missing: string[] = [];
  if (!value.purpose) missing.push("Propósito y alcance de la captura");
  if (!value.captured_on) missing.push("Fecha de captura");
  for (const { key, title } of socioeconomicSections) if (value.sections[key].status === "pendiente") missing.push(title);
  return missing;
}
export function socioeconomicLines(raw: unknown): string[] {
  if (raw == null) return [];
  const result = socioeconomicSchema.safeParse(raw);
  if (!result.success) throw new Error("El cuestionario socioeconómico tiene datos inválidos. Abre el estudio y corrígelo antes de exportar.");
  const value = result.data, pending = socioeconomicPending(value);
  const lines = ["CUESTIONARIO SOCIOECONÓMICO · CAPTURA APORTADA", `Versión de captura: ${value.version}`,
    `Propósito y alcance: ${value.purpose || "SIN REGISTRAR"}`, `Medio de captura: ${captureMethods[value.method]}`,
    `Fecha de captura: ${value.captured_on || "SIN REGISTRAR"}`,
    "El estado de cada apartado fue registrado por el responsable; no acredita comprobación independiente por Aurora."];
  for (const { key, title } of socioeconomicSections) {
    const item = value.sections[key];
    lines.push(title.toUpperCase(), `Estado aportado: ${evidenceStatuses[item.status]}`, item.statement || "SIN REGISTRAR",
      `Fuente o referencia: ${item.source || "SIN REGISTRAR"}`, `Fecha de cotejo: ${item.checked_on || "SIN REGISTRAR"}`);
  }
  lines.push("DIFERENCIAS Y VACÍOS", value.discrepancies || "Sin anotaciones; no acredita ausencia de diferencias.",
    "SEGUIMIENTO", value.follow_up || "SIN REGISTRAR", "OBSERVACIONES DEL RESPONSABLE · INTERPRETACIONES SEPARADAS", value.reviewer_notes || "SIN REGISTRAR",
    pending.length ? `Pendientes de captura: ${pending.join("; ")}.` : "Apartados registrados. Revisión humana del contenido pendiente.",
    "No genera puntuación, recomendación de contratación ni capacidad de crédito. No realiza consultas externas.");
  return lines;
}
