import { z } from "zod";
import { overtime } from "./schema";
import { SOURCES } from "./sources";
import type { ExportDocument } from "./export-document";
export const overtimeInput = z.object({ year: z.number().int().refine(y => [2027, 2028, 2029, 2030].includes(y)), rate: z.number().positive().max(1000000), hours: z.number().min(0).max(168), reference: z.string().trim().max(500).default("") }).strict();
export function overtimeDocument(values: z.infer<typeof overtimeInput>): ExportDocument {
  const p = overtimeInput.parse(values), r = overtime(p.year, p.rate, p.hours);
  return { title: "Revisión de tiempo extraordinario", draft: true, scope: "México · Marco general LFT", source: SOURCES[1].url,
    review: "Cálculo de apoyo. Revisar hechos, distribución de jornadas y régimen aplicable antes de autorizar el pago.",
    body: [`Referencia: ${p.reference || "Pendiente de completar"}`, `Año de aplicación: ${p.year}`, `Salario ordinario por hora: $${p.rate.toFixed(2)} MXN`, `Horas extraordinarias declaradas en la semana: ${p.hours}`, "", `${r.double} horas al doble × $${p.rate.toFixed(2)} × 2`, `${r.triple} horas al triple × $${p.rate.toFixed(2)} × 3`, `Importe calculado antes de impuestos: $${r.total.toFixed(2)} MXN`, "", "Datos por comprobar antes de autorizar:", "1. Identificar persona, periodo y recibos o registros que sustentan salario y horas.", "2. Revisar distribución diaria, jornada diurna/nocturna/mixta y descansos.", "3. Confirmar régimen aplicable, contrato y condiciones más favorables.", "4. Documentar diferencias, responsable y resolución en el caso.", ...(r.exceeded ? ["El excedente rebasa cuatro horas semanales. Requiere revisión; el cálculo conserva todas las horas declaradas."] : []), "", "El importe no autoriza exceder límites de jornada y no incluye impuestos ni conceptos distintos del tiempo extraordinario."].join("\n") };
}
