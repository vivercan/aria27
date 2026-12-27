import { z } from "zod";
export const institutions = [
  { id: "imss", name: "IMSS", url: "https://www.imss.gob.mx/imssdigital", mode: "Portal institucional y registro de acuses" },
  { id: "infonavit", name: "Infonavit", url: "https://empresarios.infonavit.org.mx/", mode: "Portal Empresarial y registro de acuses" },
  { id: "cfcrl", name: "Conciliación federal", url: "https://conciliacion.centrolaboral.gob.mx/", mode: "Solicitud en portal y seguimiento del folio" },
  { id: "psicometria", name: "Psicometría", url: "", mode: "Proveedor y acceso de pruebas pendientes" },
  { id: "socioeconomico", name: "Estudios socioeconómicos", url: "", mode: "Captura manual disponible; proveedor externo pendiente" },
] as const;
export const connectionSchema = z.object({ institution: z.enum(["imss", "infonavit", "cfcrl", "psicometria", "socioeconomico"]), responsible: z.string().trim().max(200), reference: z.string().trim().max(1500), status: z.enum(["pendiente", "en_tramite", "documentado"]), checked_on: z.union([z.iso.date(), z.literal("")]).transform(v => v || null), updated_at: z.iso.datetime({ offset: true }).optional() }).strict().refine(v => v.status !== "documentado" || !!(v.responsible && v.reference && v.checked_on), "Identifica responsable, fecha y evidencia");
