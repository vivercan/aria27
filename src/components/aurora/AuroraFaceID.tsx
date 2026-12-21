"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Check, Settings, UserPlus } from "lucide-react";
import { auroraRequest } from "@/lib/aurora/client";
import type { FaceIDEmployee, FaceIDLocation, FaceIDStatus } from "@/lib/aurora/faceid";

type PendingCheckin = { file: Blob; request_id: string; location: FaceIDLocation };
type Result = { ok?: boolean; tipo?: string; nombre?: string; hora?: string; error?: string; dentro_geocerca?: boolean };
export default function AuroraFaceID() {
  const [status, setStatus] = useState<FaceIDStatus | null>(null), [employees, setEmployees] = useState<FaceIDEmployee[]>([]);
  const [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false), [retry, setRetry] = useState(false), [gps, setGps] = useState("");
  const [key, setKey] = useState(""), [password, setPassword] = useState(""), [mode, setMode] = useState<"checkin" | "enroll">("checkin");
  const [employee, setEmployee] = useState(""), [consent, setConsent] = useState(""), [date, setDate] = useState("");
  const [enrollPassword, setEnrollPassword] = useState(""), [file, setFile] = useState<File | null>(null), [folio, setFolio] = useState("");
  const [enrollmentPending, setEnrollmentPending] = useState(false);
  const video = useRef<HTMLVideoElement>(null), resources = useRef<{ stream: MediaStream | null; attempt: number }>({ stream: null, attempt: 0 });
  const pending = useRef<PendingCheckin | null>(null), enrollmentId = useRef("");
  const load = useCallback(async () => {
    try {
      const result = await auroraRequest<{ settings: FaceIDStatus; employees: FaceIDEmployee[] }>("/api/aurora/faceid?employees=1");
      setStatus(result.settings); setEmployees(result.employees);
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { const cameraResources = resources.current; void load(); return () => { cameraResources.attempt++; cameraResources.stream?.getTracks().forEach(track => track.stop()); }; }, [load]);
  const stop = () => { resources.current.attempt++; resources.current.stream?.getTracks().forEach(track => track.stop()); resources.current.stream = null; setCamera(false); };
  const start = async () => {
    setError(""); setMessage(""); const attempt = ++resources.current.attempt;
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
      if (attempt !== resources.current.attempt) { next.getTracks().forEach(track => track.stop()); return; }
      resources.current.stream?.getTracks().forEach(track => track.stop()); resources.current.stream = next;
      if (video.current) { video.current.srcObject = next; await video.current.play(); }
      setCamera(true);
    } catch { stop(); setError("No se pudo abrir la cámara. Revisa el permiso de este sitio en tu navegador."); }
  };
  const sendCheckin = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      if (!pending.current) {
        const view = video.current;
        if (!view?.videoWidth || !view.videoHeight) throw new Error("Primero abre la cámara y espera a verte.");
        const canvas = document.createElement("canvas"); canvas.width = view.videoWidth; canvas.height = view.videoHeight;
        const context = canvas.getContext("2d"); if (!context) throw new Error("La cámara no está disponible.");
        context.drawImage(view, 0, 0);
        const photo = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.88));
        if (!photo) throw new Error("No se pudo tomar la fotografía.");
        const location = await new Promise<FaceIDLocation>(resolve => {
          if (!navigator.geolocation) { resolve(null); return; }
          navigator.geolocation.getCurrentPosition(p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
            () => resolve(null), { timeout: 8000, maximumAge: 0, enableHighAccuracy: true });
        });
        setGps(location ? "Ubicación enviada con la checada." : "Sin ubicación: ARIA registrará la incidencia de geocerca según su configuración.");
        pending.current = { file: photo, request_id: crypto.randomUUID(), location };
      }
      const { file: photo, ...payload } = pending.current;
      const body = new FormData(); body.set("file", photo, "face.jpg"); body.set("payload", JSON.stringify({ action: "checkin", ...payload }));
      const response = await auroraRequest<{ result: Result }>("/api/aurora/faceid/events", { method: "POST", body });
      if (!response.result?.ok) throw new Error(response.result?.error || "ARIA no confirmó la checada. Solicita una revisión.");
      const result = response.result;
      setMessage(`${result.tipo === "DUPLICADA" ? "Ya estaba registrada" : result.tipo === "SALIDA" ? "Salida registrada" : "Entrada registrada"}${result.nombre ? " · " + result.nombre : ""}${result.hora ? " · " + result.hora : ""}.`);
      pending.current = null; setRetry(false); stop();
    } catch (e) { setError((e as Error).message); setRetry(!!pending.current); }
    finally { setBusy(false); }
  };
  const configure = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      await auroraRequest("/api/aurora/faceid", { method: "POST", body: JSON.stringify({ action: "configure", key, password }) });
      setMessage("Conexión comprobada y clave guardada. La clave no se volverá a mostrar."); await load();
    } catch (e) { setError((e as Error).message); } finally { setKey(""); setPassword(""); setBusy(false); }
  };
  const toggle = async () => {
    if (!status) return;
    if (!status.enabled && !window.confirm("Activar cerrará el acceso anónimo del checador y las altas antiguas. A partir de ese momento se utilizará esta pantalla con sesión de Aurora. ¿Activar el acceso protegido?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await auroraRequest("/api/aurora/faceid", { method: "POST", body: JSON.stringify({ action: "enable", enabled: !status.enabled, password }) });
      setMessage(status.enabled ? "Checador pausado. El acceso anónimo permanece cerrado." : "Checador protegido activado. Haz una prueba de entrada y salida.");
      stop(); await load();
    } catch (e) { setError((e as Error).message); } finally { setPassword(""); setBusy(false); }
  };
  const enroll = async (event: FormEvent) => {
    event.preventDefault(); if (!file) return;
    setBusy(true); setError(""); setMessage("");
    if (!enrollmentId.current) enrollmentId.current = crypto.randomUUID();
    const requestId = enrollmentId.current; setFolio(requestId);
    try {
      const body = new FormData(); body.set("file", file); body.set("payload", JSON.stringify({ action: "enroll", request_id: requestId,
        employee_id: employee, password: enrollPassword, consent_reference: consent, consent_date: date }));
      const response = await fetch("/api/aurora/faceid/events", { method: "POST", body, credentials: "same-origin", cache: "no-store" });
      const outcome = await response.json().catch(() => null) as { ok?: boolean; error?: string; request_id?: string } | null;
      if (!response.ok || !outcome?.ok) {
        setError(outcome?.error || "No se pudo confirmar el resultado del alta.");
        setEnrollmentPending(!outcome || !!outcome.request_id);
        return;
      }
      setMessage("Fotografía agregada al empleado en CompreFace y alta documentada en ARIA.");
      setFile(null); enrollmentId.current = ""; setEnrollmentPending(false); setFolio("");
    } catch (e) { setError((e as Error).message); setEnrollmentPending(true); }
    finally { setEnrollPassword(""); setBusy(false); }
  };
  return <section id="aurora-faceid" className="aur-panel" style={{ marginTop: 20, scrollMarginTop: 90 }}>
    <div className="aur-section-head"><div><div className="aur-eyebrow">CHECADOR FACIAL</div><h2>Presente. Y registrado.</h2></div><span className={"aur-status " + (status?.enabled ? "ok" : "wait")}>{status?.enabled ? "ACTIVO" : "POR ACTIVAR"}</span></div>
    <p>Usa el registro facial de ARIA. Elige una acción y sigue las indicaciones.</p>
    {error && <div className="aur-banner error" role="alert">{error}</div>}{message && <div className="aur-banner success" role="status"><Check size={18}/>{message}</div>}
    <div className="aur-actions" style={{ margin: "16px 0" }}><button className={mode === "checkin" ? "aur-primary" : "aur-outline"} disabled={busy} onClick={() => setMode("checkin")}><Camera size={18}/>Marcar asistencia</button><button className={mode === "enroll" ? "aur-primary" : "aur-outline"} disabled={busy} onClick={() => { stop(); setMode("enroll"); }}><UserPlus size={18}/>Registrar rostro</button></div>
    <div hidden={mode !== "checkin"}>
      <video ref={video} muted playsInline aria-label="Vista de la cámara para marcar asistencia" style={{ width: "100%", maxWidth: 540, maxHeight: 320, borderRadius: 18, background: "#080b0a", display: camera ? "block" : "none" }}/>
      <p className="aur-footnote">1. Abre la cámara. 2. Mira de frente, sin otra persona en el encuadre. 3. Pulsa registrar. Se solicitará ubicación para la geocerca de ARIA.</p>
      <div className="aur-actions">{!camera && <button className="aur-primary" disabled={busy || !status?.enabled} onClick={() => void start()}><Camera size={18}/>Abrir cámara</button>}
        <button className="aur-primary" disabled={busy || !status?.enabled || (!camera && !retry)} onClick={() => void sendCheckin()}>{busy ? "Registrando…" : retry ? "Reintentar el mismo envío" : "Registrar entrada o salida"}</button>
        {camera && <button className="aur-outline" disabled={busy} onClick={stop}>Cerrar cámara</button>}
        {retry && <button className="aur-outline" disabled={busy} onClick={() => { pending.current = null; setRetry(false); setError(""); }}>Tomar otra foto</button>}</div>
      {gps && <p className="aur-footnote">{gps}</p>}
    </div>
    {mode === "enroll" && <form onSubmit={enroll}>
      <p>Selecciona al empleado y una fotografía clara. Cada envío agrega una imagen; conserva las imágenes anteriores.</p>
      <fieldset disabled={busy || !status?.enabled || enrollmentPending} style={{ border: 0, padding: 0 }}><div className="aur-form-grid">
        <label className="aur-field">Empleado de ARIA<select required value={employee} onChange={e => { setEmployee(e.target.value); enrollmentId.current = ""; }}><option value="">Selecciona una persona</option>{employees.map(v => <option key={v.id} value={v.id}>{v.full_name}{v.employee_number ? " · " + v.employee_number : ""}</option>)}</select></label>
        <label className="aur-field">Fotografía JPG o PNG · máximo 2 MB<input type="file" accept="image/jpeg,image/png" capture="user" required onChange={e => { setFile(e.target.files?.[0] || null); enrollmentId.current = ""; }}/></label>
        <label className="aur-field">Documento o folio del consentimiento<input required minLength={5} maxLength={1000} value={consent} onChange={e => setConsent(e.target.value)}/></label>
        <label className="aur-field">Fecha de autorización<input type="date" required value={date} onChange={e => setDate(e.target.value)}/></label>
      </div></fieldset>
      <label className="aur-field">Contraseña de Aurora<input type="password" autoComplete="current-password" required maxLength={256} value={enrollPassword} onChange={e => setEnrollPassword(e.target.value)} disabled={busy}/></label>
      <p className="aur-footnote">La referencia identifica una autorización ya recabada; este formulario no obtiene el consentimiento de la persona.</p>
      <button className="aur-primary" disabled={busy || !status?.enabled || !file}>{busy ? "Registrando…" : enrollmentPending ? "Consultar el mismo folio" : "Agregar fotografía"}</button>
      {folio && <p className="aur-footnote">Folio de seguimiento: {folio}</p>}
      {enrollmentPending && <p className="aur-footnote">No repitas el alta con otro folio hasta revisar su resultado en CompreFace. Conservamos el mismo envío para evitar duplicarlo.</p>}
    </form>}
    <details style={{ marginTop: 20 }}><summary><Settings size={16} style={{ display: "inline" }}/> Configurar conexión facial</summary>
      <form onSubmit={configure}><p>Conecta el servicio FaceID27 existente. La clave se guarda para uso exclusivo del servidor.</p><div className="aur-form-grid">
        <label className="aur-field">Clave del servicio<input type="password" autoComplete="new-password" required maxLength={36} value={key} onChange={e => setKey(e.target.value)} disabled={busy} placeholder={status?.configured ? "Guardada · introduce otra solo para cambiarla" : "Clave de FaceID27"}/></label>
        <label className="aur-field">Contraseña de Aurora<input type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={e => setPassword(e.target.value)} disabled={busy}/></label></div>
        <div className="aur-actions"><button className="aur-secondary" disabled={busy}>Comprobar y guardar clave</button><button type="button" className="aur-outline" disabled={busy || !status?.configured || !password} onClick={() => void toggle()}>{status?.enabled ? "Pausar checador" : "Activar acceso protegido"}</button></div>
      </form><p className="aur-footnote">{status?.verified_at ? "Última comprobación: " + new Date(status.verified_at).toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) : "Todavía no se ha comprobado una clave."} Al activar, las páginas antiguas dejan de registrar de forma anónima.</p>
    </details>
  </section>;
}
