"use client";
import { useEffect, useState, type FormEvent } from "react";
import { RefreshCw, Settings } from "lucide-react";
import { auroraRequest } from "@/lib/aurora/client";
import { incrementalRange, issueLabels, type AttendanceDashboard } from "@/lib/aurora/attendance";

export default function AuroraAttendance({ onTime }: { onTime: () => void }) {
  const [data, setData] = useState<AttendanceDashboard | null>(null);
  const [error, setError] = useState(""), [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false), [configure, setConfigure] = useState(false);
  const [range, setRange] = useState(() => incrementalRange(null));
  const [employee, setEmployee] = useState(""), [person, setPerson] = useState("");
  const [password, setPassword] = useState(""), [apiKey, setApiKey] = useState("");
  const [url, setUrl] = useState("https://aria.jjcrm27.com"), [enabled, setEnabled] = useState(false), [automatic, setAutomatic] = useState(false);
  const [readerName, setReaderName] = useState(""), [model, setModel] = useState(""), [vendor, setVendor] = useState("generic");
  const [issued, setIssued] = useState<{ secret: string; webhook_path: string } | null>(null);
  async function load() {
    try {
      const next = await auroraRequest<AttendanceDashboard>("/api/aurora/attendance");
      setData(next); setUrl(next.settings.aria_base_url); setEnabled(next.settings.enabled); setAutomatic(next.settings.auto_sync);
    } catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { void load(); }, []);
  async function act(payload: unknown, success: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await auroraRequest<{ secret?: string; webhook_path?: string }>("/api/aurora/attendance", { method: "POST", body: JSON.stringify(payload) });
      if (result.secret && result.webhook_path) setIssued({ secret: result.secret, webhook_path: result.webhook_path });
      setMessage(success); await load();
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); setPassword(""); setApiKey(""); }
  }
  const stamp = (v: string | null) => v ? new Date(v).toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) : "Sin registro";
  const save = (e: FormEvent) => { e.preventDefault(); void act({ action: "settings", aria_base_url: url, enabled, auto_sync: automatic, ...(apiKey ? { aria_api_key: apiKey } : {}), password }, "Conexión guardada."); };
  const available = data?.employees.filter(e => !data.links.some(l => l.aria_employee_id === e.id)) || [];
  return <section className="aur-panel" style={{ marginTop: 20 }} aria-label="Conexión de asistencias ARIA">
    <div className="aur-section-head"><div><div className="aur-eyebrow">ARIA → AURORA</div><h2>Que cada jornada cuente.</h2></div><button className="aur-outline" onClick={() => setConfigure(v => !v)}><Settings size={16} />Configurar conexión</button></div>
    {error && <div className="aur-banner error" role="alert">{error}</div>}
    {message && <div className="aur-banner success" role="status">{message}</div>}
    {!data ? <button className="aur-outline" onClick={() => void load()}>Consultar estado</button> : <>
      <div className="aur-bio-grid">
        <div><strong>Última sincronización</strong><p>{stamp(data.settings.last_success_at)}</p><small>{data.settings.enabled ? "Conexión activa" : "Conexión apagada"} · {data.links.length} empleados vinculados</small></div>
        <div><strong>{data.pending_total} pendientes de revisión</strong><p>{data.settings.last_error_code ? "La última ejecución tuvo un error. Consulta el registro." : "Se conservan los registros y las correcciones manuales."}</p></div>
        <div><button className="aur-primary" onClick={onTime}>Ver jornadas</button><p className="aur-footnote">Zona de Ciudad de México. Revisa los descansos antes de usar la jornada para cálculos.</p></div>
      </div>
      <form onSubmit={e => { e.preventDefault(); void act({ action: "sync", range }, "Sincronización terminada. Revisa los pendientes y las jornadas."); }}>
        <div className="aur-form-grid"><label className="aur-field">Desde<input type="date" required value={range.from} onChange={e => setRange(v => ({ ...v, from: e.target.value }))} /></label><label className="aur-field">Hasta<input type="date" required value={range.to} min={range.from} onChange={e => setRange(v => ({ ...v, to: e.target.value }))} /></label></div>
        <button className="aur-primary" disabled={busy || !data.settings.enabled}><RefreshCw size={16} />{busy ? "Procesando…" : "Sincronizar asistencias"}</button><p className="aur-footnote">Hasta 31 días. Repetir el rango no duplica registros. Para correcciones antiguas, selecciona sus fechas.</p>
      </form>
      <details style={{ marginTop: 18 }}><summary>Vincular empleados ({available.length} disponibles)</summary>
        <p>Elige a la misma persona en ambos sistemas. Al crear un expediente, solo se copian nombre, puesto y área. Revisa después sus datos.</p>
        <form onSubmit={e => { e.preventDefault(); void act({ action: "link", employee_id: employee, person_id: person || null }, "Empleado vinculado. Ya puedes sincronizar sus asistencias."); }}>
          <div className="aur-form-grid"><label className="aur-field">Empleado en ARIA<select required value={employee} onChange={e => setEmployee(e.target.value)}><option value="">Seleccionar empleado</option>{available.map(e => <option value={e.id} key={e.id}>{e.employee_number} · {e.full_name}</option>)}</select></label><label className="aur-field">Persona en Aurora<select value={person} onChange={e => setPerson(e.target.value)}><option value="">Crear expediente con datos mínimos</option>{data.people.filter(p => !data.links.some(l => l.aurora_person_id === p.id)).map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label></div>
          <button className="aur-secondary" disabled={busy || !employee}>Confirmar vínculo</button>
        </form>
        <ul>{data.links.map(l => <li key={l.aria_employee_id}>{data.employees.find(e => e.id === l.aria_employee_id)?.full_name || l.aria_employee_id} → {data.people.find(p => p.id === l.aurora_person_id)?.full_name || l.aurora_person_id}</li>)}</ul>
      </details>
      {configure && <div style={{ marginTop: 20 }}>
        <form onSubmit={save}><h3>Conexión con ARIA</h3><p className="aur-footnote">Se consulta la base compartida en el servidor. La URL identifica ARIA; cambiarla no conecta otro servidor. La clave opcional se cifra para una futura API y no es necesaria hoy.</p><div className="aur-form-grid">
          <label className="aur-field">Dirección de ARIA<input type="url" value={url} required onChange={e => setUrl(e.target.value)} maxLength={300} /></label>
          <label className="aur-field">Clave de API opcional<input type="password" autoComplete="new-password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder={data.settings.has_api_key ? "Guardada; dejar vacío para conservar" : "No necesaria en esta conexión"} maxLength={4096} /></label>
          <label><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Activar sincronización</label><label><input type="checkbox" checked={automatic} onChange={e => setAutomatic(e.target.checked)} /> Sincronizar cada 15 minutos</label>
          <label className="aur-field">Contraseña de Aurora<input type="password" required value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" maxLength={256} /></label>
        </div><button className="aur-primary" disabled={busy}>Guardar conexión</button></form>
        <form onSubmit={e => { e.preventDefault(); void act({ action: "reader", name: readerName, model, vendor, password }, "Conector de prueba creado. Guarda su clave; se muestra una sola vez."); }} style={{ marginTop: 24 }}><h3>Preparar lector físico</h3><p>Recibe eventos JSON de prueba. Cada fabricante necesita un adaptador verificado para el modelo antes de registrar jornadas.</p>
          <div className="aur-form-grid"><label className="aur-field">Nombre del equipo<input required maxLength={80} value={readerName} onChange={e => setReaderName(e.target.value)} /></label><label className="aur-field">Fabricante<select value={vendor} onChange={e => setVendor(e.target.value)}><option value="generic">JSON de prueba</option><option value="zkteco">ZKTeco · ADMS / push</option><option value="hikvision">Hikvision · ISAPI</option><option value="suprema">Suprema · BioStar</option><option value="anviz">Anviz</option></select></label><label className="aur-field">Modelo<input maxLength={100} value={model} onChange={e => setModel(e.target.value)} /></label><label className="aur-field">Contraseña de Aurora<input type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={e => setPassword(e.target.value)} /></label></div>
          <button className="aur-secondary" disabled={busy}>Crear conexión de prueba</button>
        </form>
      </div>}
      {issued && <div className="aur-banner" role="status"><strong>Guarda la clave antes de cerrar.</strong><p>Se muestra una sola vez. Guárdala en el conector del equipo; no la envíes por chat.</p><label className="aur-field">Clave privada<input readOnly type="password" value={issued.secret} onFocus={e => e.target.select()} /></label><label className="aur-field">Ruta del webhook<input readOnly value={issued.webhook_path} /></label><button className="aur-outline" onClick={() => setIssued(null)}>Ya la guardé</button></div>}
      {data.readers.length > 0 && <div><h3>Lectores preparados</h3>{data.readers.map(r => <div className="aur-passkey-row" key={r.id}><div><strong>{r.name} · {r.model || r.vendor}</strong><small>{r.enabled ? "Solo pruebas" : "Desactivado"} · Última recepción: {stamp(r.last_received_at)}</small></div>{r.enabled && configure && <button className="aur-outline" disabled={busy || !password} onClick={() => void act({ action: "disable_reader", reader_id: r.id, password }, "Lector desactivado.")}>Desactivar</button>}</div>)}</div>}
      <details style={{ marginTop: 18 }}><summary>Registro y pendientes</summary>{data.runs.length === 0 && <p>Todavía sin ejecuciones.</p>}{data.runs.map(r => <p key={r.id}><strong>{r.date_from} → {r.date_to}</strong> · {r.status === "success" ? "Terminada" : r.status === "failed" ? "Falló" : "En proceso"}<br />{r.inserted} nuevas · {r.updated} actualizadas · {r.unchanged} sin cambios · {r.pending} pendientes · intento {r.attempt}{r.error_code ? ` · ${r.error_code}` : ""}</p>)}{data.issues.length > 0 && <><h3>Requieren atención</h3><p>Hasta 50 de {data.pending_total} pendientes. Identificador de la asistencia original:</p>{data.issues.map(i => <p key={i.aria_attendance_id}>{issueLabels[i.reason] || i.reason}<br /><small>{i.aria_attendance_id}</small></p>)}</>}</details>
    </>}
  </section>;
}
