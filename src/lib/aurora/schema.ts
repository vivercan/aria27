import { z } from "zod";
import { socioeconomicSchema, socioeconomicPending } from "./socioeconomic";

const text = (max = 500) => z.string().trim().max(max).default("");
const required = (max = 200) => z.string().trim().min(1, "Completa este campo").max(max);
const optionalId = z.union([z.uuid(), z.literal(""), z.null()]).transform(v => v || null).default(null);
const date = z.union([z.iso.date(), z.literal(""), z.null()]).transform(v => v || null).default(null);
const email = z.union([z.email(), z.literal("")]).default("");
const status = (values: readonly [string, ...string[]]) => z.enum(values).default(values[0]);

export const schemas = {
  vacancies: z.object({ title: required(), department: text(100), location: text(150), description: text(6000), requirements: text(4000), status: status(["abierta", "pausada", "cubierta", "cerrada"]) }).strict(),
  candidates: z.object({ full_name: required(), email, phone: text(40), location: text(150), desired_role: text(200), skills: text(3000), experience: text(4000), source: text(300), vacancy_id: optionalId, stage: status(["nuevo", "contactado", "entrevista", "evaluacion", "oferta", "contratado", "archivado"]), notes: text(5000) }).strict(),
  evaluations: z.object({ candidate_id: z.uuid(), type: z.enum(["socioeconomico", "psicometrico", "referencias_laborales", "buro_laboral"]), status: status(["pendiente", "en_proceso", "completado", "cancelado"]), instrument: text(250), provider: text(250), responsible: required(), scheduled_on: date, completed_on: date, consent_reference: required(1000), consent_date: z.iso.date(), findings: text(12000), source_reference: text(1500), socioeconomic: socioeconomicSchema.nullable().optional() }).strict().superRefine((v, ctx) => {
    if (v.status === "completado") {
      for (const key of ["completed_on", "findings", "source_reference"] as const) if (!v[key]) ctx.addIssue({code:"custom",path:[key],message:"Necesario para completar el estudio"});
      if (v.type === "psicometrico" && !v.instrument) ctx.addIssue({code:"custom",path:["instrument"],message:"Identifica el instrumento aplicado"});
    }
    if (v.completed_on && v.completed_on < v.consent_date) ctx.addIssue({code:"custom",path:["completed_on"],message:"La aplicación debe ser posterior a la autorización"});
    if (v.socioeconomic) {
      if (v.type !== "socioeconomico") ctx.addIssue({ code: "custom", path: ["socioeconomic"], message: "El cuestionario solo corresponde a estudios socioeconómicos" });
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const dates: [string, string | null][] = [["captured_on", v.socioeconomic.captured_on], ...Object.entries(v.socioeconomic.sections).map(([key, item]): [string, string | null] => [`sections.${key}.checked_on`, item.checked_on])];
      for (const [path, value] of dates) if (value && (value < v.consent_date || value > today)) ctx.addIssue({ code: "custom", path: ["socioeconomic", ...path.split(".")], message: "La fecha debe estar entre la autorización y hoy" });
      if (v.completed_on && v.socioeconomic.captured_on && v.completed_on < v.socioeconomic.captured_on) ctx.addIssue({ code: "custom", path: ["completed_on"], message: "La aplicación no puede ser anterior a la captura del cuestionario" });
      if (v.status === "completado") {
        const missing = socioeconomicPending(v.socioeconomic);
        if (missing.length) ctx.addIssue({ code: "custom", path: ["socioeconomic"], message: `Completa la captura o conserva el estudio en proceso: ${missing.join(", ")}` });
      }
    }
  }),
  people: z.object({ full_name: required(), email, phone: text(40), position: required(), department: text(150), company: text(200), start_date: date, status: status(["activo", "baja"]), notes: text(4000) }).strict(),
  cases: z.object({ title: required(), person_id: optionalId, category: status(["consulta", "incidencia", "documentacion", "seguimiento"]), status: status(["abierto", "en_revision", "resuelto", "archivado"]), responsible: text(200), due_date: date, facts: required(10000), resolution: text(8000) }).strict(),
  time_entries: z.object({ person_id: z.uuid(), work_date: z.iso.date(), start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida"), end_time: z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), z.literal("")]).default(""), break_minutes: z.coerce.number().int().min(0).max(720).default(0), status: status(["registrado", "por_aclarar", "aclarado"]), notes: text(4000), correction_reason: text(2000) }).strict(),
};

export type Resource = keyof typeof schemas;
export const RESOURCES = Object.keys(schemas) as Resource[];
export const isResource = (v: string): v is Resource => RESOURCES.includes(v as Resource);
export const tables: Record<Resource, string> = { vacancies:"aurora_vacancies", candidates:"aurora_candidates", evaluations:"aurora_evaluations", people:"aurora_people", cases:"aurora_cases", time_entries:"aurora_time_entries" };
export const canUseAurora = (role: string) => ["admin", "administrador", "rh", "direccion"].includes(role.toLowerCase());

export function csvCell(v: unknown): string {
  let value = String(v ?? "");
  if (/^[=+@\-\t\r]/.test(value)) value = "'" + value;
  return '"' + value.replace(/"/g, '""') + '"';
}

export function overtime(year: number, rate: number, hours: number) {
  if (![2027,2028,2029,2030].includes(year) || !Number.isFinite(rate) || !Number.isFinite(hours) || rate <= 0 || hours < 0 || hours > 168) throw new Error("Revisa año, salario por hora y horas extraordinarias");
  const limit = ({2027:9,2028:10,2029:11,2030:12} as Record<number,number>)[year];
  const double = Math.min(hours,limit), triple = Math.max(0,hours-limit);
  return {double,triple,total:Math.round((double*rate*2+triple*rate*3)*100)/100,exceeded:triple>4};
}
