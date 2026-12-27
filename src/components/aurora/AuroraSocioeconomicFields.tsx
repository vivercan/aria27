"use client";
import { useState } from "react";
import { captureMethods, emptySocioeconomic, evidenceStatuses, socioeconomicSections, type SocioeconomicIntake } from "@/lib/aurora/socioeconomic";

export default function AuroraSocioeconomicFields({ value, onChange, studyType }: {
  value: SocioeconomicIntake | null; onChange: (value: SocioeconomicIntake | null) => void; studyType: unknown;
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  if (!value) return studyType === "socioeconomico" ? <section className="aur-socioeconomic wide" aria-label="Cuestionario socioeconómico">
    <h3>La información, en su lugar.</h3><p>Captura el estudio por apartados, con fuente y seguimiento.</p>
    <button type="button" className="aur-secondary" onClick={() => onChange(emptySocioeconomic())}>Agregar cuestionario socioeconómico</button>
  </section> : null;
  const update = (key: keyof SocioeconomicIntake, next: unknown) => onChange({ ...value, [key]: next });
  const recorded = socioeconomicSections.filter(({ key }) => value.sections[key].status !== "pendiente").length;
  return <section className="aur-socioeconomic wide" aria-label="Cuestionario socioeconómico">
    <h3>Cuestionario socioeconómico</h3>
    <p>{recorded} de {socioeconomicSections.length} apartados registrados. La presencia de datos no verifica su contenido.</p>
    <p className="aur-footnote">Captura solo información pertinente al propósito autorizado. Identifica al responsable y la autorización en el estudio.</p>
    {studyType !== "socioeconomico" && <p className="aur-banner error" role="alert">Este cuestionario pertenece a un estudio socioeconómico. Conserva ese tipo o retira el cuestionario antes de guardar.</p>}
    <div className="aur-form-grid">
      <label className="aur-field wide">Propósito y alcance<textarea maxLength={1000} value={value.purpose} onChange={e => update("purpose", e.target.value)} rows={2}/></label>
      <label className="aur-field">Medio de captura<select value={value.method} onChange={e => update("method", e.target.value)}>{Object.entries(captureMethods).map(([key, title]) => <option value={key} key={key}>{title}</option>)}</select></label>
      <label className="aur-field">Fecha de captura<input type="date" value={value.captured_on || ""} onChange={e => update("captured_on", e.target.value || null)}/></label>
    </div>
    {socioeconomicSections.map(({ key, title, hint }, index) => {
      const item = value.sections[key];
      const change = (field: string, next: string | null) => onChange({ ...value, sections: { ...value.sections, [key]: { ...item, [field]: next } } });
      return <details key={key} className="aur-socioeconomic-section" open={index === 0 ? true : undefined}>
        <summary>{index + 1}. {title}<small>{evidenceStatuses[item.status]}</small></summary>
        <p className="aur-footnote">{hint}</p>
        <div className="aur-form-grid">
          <label className="aur-field wide">Estado de {title.toLowerCase()}<select value={item.status} onChange={e => change("status", e.target.value)}>{Object.entries(evidenceStatuses).map(([key, title]) => <option value={key} key={key}>{title}</option>)}</select></label>
          <label className="aur-field wide">Dato aportado o motivo por el que no aplica<textarea maxLength={2400} value={item.statement} onChange={e => change("statement", e.target.value)} rows={3}/></label>
          <label className="aur-field">Fuente o referencia documental<textarea maxLength={800} value={item.source} onChange={e => change("source", e.target.value)} rows={2}/></label>
          <label className="aur-field">Fecha de cotejo<input type="date" value={item.checked_on || ""} onChange={e => change("checked_on", e.target.value || null)}/></label>
        </div>
      </details>;
    })}
    <div className="aur-form-grid">
      <label className="aur-field wide">Diferencias y datos pendientes<textarea maxLength={3000} value={value.discrepancies} onChange={e => update("discrepancies", e.target.value)} rows={3}/></label>
      <label className="aur-field wide">Seguimiento y documentos por solicitar<textarea maxLength={3000} value={value.follow_up} onChange={e => update("follow_up", e.target.value)} rows={3}/></label>
      <label className="aur-field wide">Observaciones del responsable · interpretaciones separadas<textarea maxLength={3000} value={value.reviewer_notes} onChange={e => update("reviewer_notes", e.target.value)} rows={3}/></label>
    </div>
    <p className="aur-footnote">Puedes guardar una captura pendiente. Para marcar el estudio como completado, termina los apartados o explica por qué no aplican. Los anexos se agregan desde Documentos o el expediente.</p>
    {!confirmRemove ? <button type="button" className="aur-outline" onClick={() => setConfirmRemove(true)}>Retirar cuestionario de esta captura</button>
      : <div className="aur-actions"><p>Se retirarán estos apartados al guardar el estudio.</p><button type="button" className="aur-outline" onClick={() => setConfirmRemove(false)}>Conservar cuestionario</button><button type="button" className="aur-outline" onClick={() => { setConfirmRemove(false); onChange(null); }}>Confirmar retirada</button></div>}
  </section>;
}
