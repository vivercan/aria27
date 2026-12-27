"use client";
import { fields, labels, type Field } from "@/lib/aurora/fields";
import type { Resource } from "@/lib/aurora/schema";
import type { WorkspaceSettings } from "@/lib/aurora/workspace";
import type { SocioeconomicIntake } from "@/lib/aurora/socioeconomic";
import AuroraSocioeconomicFields from "./AuroraSocioeconomicFields";
export type CaptureRow = { id: string; [key: string]: unknown };
export type CaptureBundle = { items: CaptureRow[]; total: number };
const str = (value: unknown) => String(value ?? "");
export function initialCaptureValues(resource: Resource, initial: Record<string, unknown> = {}, workspace?: WorkspaceSettings) {
  return Object.fromEntries(fields[resource].map(field => [field.key, initial[field.key] ?? (field.type === "socioeconomic" ? null : field.key === "company" ? (workspace?.legal_name || workspace?.company_name || "") : field.type === "select" && !field.relation ? field.options?.[0] : field.type === "number" ? 0 : "")]));
}
/** Used by both live record capture and the isolated practice workflow. */
export default function AuroraCaptureFields({ resource, values, onChange, data, workspace, titleOf, selectedFields = fields[resource], editing = false, autoFocus = true }: {
  resource: Resource; values: Record<string, unknown>; onChange: (key: string, value: unknown) => void;
  data: Record<Resource, CaptureBundle>; workspace?: WorkspaceSettings; titleOf: (resource: Resource, row: CaptureRow) => string;
  selectedFields?: Field[]; editing?: boolean; autoFocus?: boolean;
}) {
  return <div className="aur-form-grid">{selectedFields.map((field, index) => field.type === "socioeconomic"
    ? <AuroraSocioeconomicFields key={field.key} value={(values[field.key] as SocioeconomicIntake | null) || null} onChange={value => onChange(field.key, value)} studyType={values.type}/>
    : <label className={"aur-field " + (field.type === "textarea" ? "wide" : "")} key={field.key}>
    {field.label}{field.required ? " *" : ""}
    {field.type === "select" ? <select required={field.required} value={str(values[field.key])} onChange={e => onChange(field.key, e.target.value)} autoFocus={autoFocus && index === 0}>
      {field.relation ? <><option value="">Seleccionar</option>{data[field.relation].items.map(row => <option key={row.id} value={row.id}>{titleOf(field.relation!, row)}</option>)}</> : field.options?.map(option => <option key={option} value={option}>{labels[option] || option}</option>)}
    </select> : field.type === "textarea" ? <textarea required={field.required || (resource === "time_entries" && editing && field.key === "correction_reason")} value={str(values[field.key])} onChange={e => onChange(field.key, e.target.value)} rows={field.key === "findings" ? 7 : 3}/>
      : <input type={field.type || "text"} list={["department", "location"].includes(field.key) ? "aur-options-" + field.key : undefined} required={field.required} value={str(values[field.key])} min={field.type === "number" ? 0 : undefined} max={field.key === "break_minutes" ? 720 : undefined} onChange={e => onChange(field.key, field.type === "number" ? Number(e.target.value) : e.target.value)} autoFocus={autoFocus && index === 0}/>}
    {["department", "location"].includes(field.key) && <datalist id={"aur-options-" + field.key}>{(field.key === "department" ? workspace?.departments : workspace?.locations)?.map(option => <option key={option} value={option}/>)}</datalist>}
    {field.hint && <small>{field.hint}</small>}
    {field.relation && data[field.relation].total > data[field.relation].items.length && <small>Se muestran los registros cargados. Carga más desde la sección relacionada para seleccionarlos aquí.</small>}
  </label>)}</div>;
}
