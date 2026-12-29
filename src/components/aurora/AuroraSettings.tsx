"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Building2, Contact, FilePenLine, Layers, Save } from "lucide-react";
import { emptyWorkspace, type WorkspaceSettings } from "@/lib/aurora/workspace";
import { auroraRequest } from "@/lib/aurora/client";
export type WorkspaceResponse = { settings: WorkspaceSettings; updated_at: string | null };
export default function AuroraSettings({ value, onSaved, onReload, onTemplates, onInstall, onLogout }: { value: WorkspaceResponse | null; onSaved: (value: WorkspaceResponse) => void; onReload: () => void; onTemplates: () => void; onInstall: () => void; onLogout: () => void }) {
  const [draft, setDraft] = useState(emptyWorkspace);
  const [departments, setDepartments] = useState("");
  const [locations, setLocations] = useState("");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  useEffect(() => { if (value) { setDraft(value.settings); setDepartments(value.settings.departments.join("\n")); setLocations(value.settings.locations.join("\n")); } }, [value]);
  const list = (text: string) => [...new Set(text.split("\n").map(x => x.trim()).filter(Boolean))];
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (!value) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await auroraRequest<WorkspaceResponse>("/api/aurora/settings", { method: "PATCH", body: JSON.stringify({ values: { ...draft, departments: list(departments), locations: list(locations) }, updated_at: value.updated_at }) });
      onSaved(result); setMessage("Configuración guardada. Ya se puede usar en altas y formatos.");
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const field = (key: keyof WorkspaceSettings, label: string, type = "text", wide = false) => <label className={"aur-field" + (wide ? " wide" : "")} key={key}>{label}<input type={type} value={String(draft[key])} onChange={e => { setDraft(d => ({ ...d, [key]: e.target.value })); setMessage(""); }} maxLength={key === "address" ? 700 : key === "tax_id" ? 13 : 250} /></label>;
  return <>
    <div className="aur-page-head"><div><div className="aur-eyebrow">CONFIGURACIÓN</div><h1>Tu empresa.<br />Todo desde aquí.</h1><p>Estos datos completan los formatos y aparecen como sugerencias en las altas.</p></div></div>
    {!value ? <div className="aur-empty"><p>No se ha cargado la configuración.</p><button className="aur-secondary" onClick={onReload}>Cargar configuración</button></div> : <form onSubmit={save}>
      {error && <div className="aur-banner error" role="alert">{error}<button type="button" onClick={onReload}>Recargar</button></div>}
      {message && <div className="aur-banner success" role="status">{message}</div>}
      <div className="aur-settings-grid">
        <section className="aur-panel"><h2><Building2 size={22} />Empresa</h2><div className="aur-form-grid">{field("company_name", "Nombre comercial")}{field("legal_name", "Razón social")}{field("tax_id", "RFC")}{field("representative", "Representante")}{field("address", "Domicilio", "text", true)}{field("city", "Ciudad o municipio")}{field("state", "Estado")}</div></section>
        <section className="aur-panel"><h2><Contact size={22} />Contacto de RH</h2><div className="aur-form-grid">{field("hr_name", "Responsable de RH", "text", true)}{field("contact_email", "Correo de contacto", "email")}{field("phone", "Teléfono", "tel")}</div><p className="aur-footnote">Se usarán estos datos cuando un formato incluya el contacto de Recursos Humanos.</p></section>
        <section className="aur-panel"><h2><Layers size={22} />Áreas y sedes</h2><div className="aur-form-grid"><label className="aur-field">Áreas<textarea value={departments} onChange={e => setDepartments(e.target.value)} rows={5} placeholder="Una por renglón" /><small>Por ejemplo: Operaciones, Administración.</small></label><label className="aur-field">Sedes o centros de trabajo<textarea value={locations} onChange={e => setLocations(e.target.value)} rows={5} placeholder="Una por renglón" /><small>Aparecen como sugerencias al capturar ubicaciones.</small></label></div></section>
        <section className="aur-panel"><h2><Contact size={22} />Protocolo de candidatos</h2><div className="aur-form-grid">{field("study_provider", "Proveedor de estudios")}{field("study_provider_email", "Correo del proveedor", "email")}<label className="aur-field wide">Información que solicitas<textarea rows={4} maxLength={4000} value={draft.requested_information} onChange={e=>setDraft(d=>({...d,requested_information:e.target.value}))} placeholder="CV, disponibilidad y requisitos relacionados con el puesto" /></label><label className="aur-field wide">Indicaciones para responder<textarea rows={3} maxLength={4000} value={draft.request_instructions} onChange={e=>setDraft(d=>({...d,request_instructions:e.target.value}))} /></label></div><p className="aur-footnote">El correo de contacto de RH recibe las respuestas. Cada solicitud se revisa antes de enviarse.</p></section>
        <section className="aur-panel"><h2><FilePenLine size={22} />Tus formatos</h2><p>Elige una base, cambia su contenido o crea una plantilla propia. Después complétala con los datos de tu empresa y de la persona.</p><button type="button" className="aur-secondary" style={{ marginTop: 18 }} onClick={onTemplates}>Administrar formatos</button></section>
        <section className="aur-panel"><h2>Biométricos y checador</h2><div className="aur-form-grid">{field("face_checkin_url","Enlace HTTPS del checador facial","url",true)}{field("face_admin_url","Enlace HTTPS para administrar altas","url",true)}{field("fingerprint_device_model","Marca y modelo del reloj de huella","text",true)}</div><p className="aur-footnote">Si los enlaces están vacíos, se usan los accesos actuales de ARIA27. Estos enlaces no sincronizan registros por sí solos. No escribas claves ni contraseñas aquí.</p></section>
      </div><div className="aur-settings-save"><button className="aur-primary blue" disabled={busy}><Save size={17} />{busy ? "Guardando…" : "Guardar configuración"}</button></div>
    </form>}
    <div className="aur-settings-access"><span>Cuenta de acceso: Aurora</span><button className="aur-outline" onClick={onInstall}>Instalar aplicación</button><button className="aur-outline" onClick={onLogout}>Cerrar sesión</button></div>
  </>;
}
