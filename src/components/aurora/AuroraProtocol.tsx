"use client";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ClipboardCheck, Download, FileText, Mail, Plus, RefreshCw, Send, Upload } from "lucide-react";
import { auroraRequest } from "@/lib/aurora/client";
import { communicationKinds, initialMail, mailStatuses, type Communication, type CommunicationInput, type ProtocolRecord, type SelectedDocument } from "@/lib/aurora/protocol";
import { labels } from "@/lib/aurora/fields";
import type { WorkspaceSettings } from "@/lib/aurora/workspace";
import AuroraDossierReview from "./AuroraDossierReview";
type ProtocolData = { candidate: ProtocolRecord; evaluations: ProtocolRecord[]; documents: SelectedDocument[]; communications: Communication[]; counts: { evaluations: number; documents: number; communications: number }; connection: { configured: boolean; paused: boolean; from: string } };
const label = (s: unknown) => labels[String(s)] || String(s || "");
export default function AuroraProtocol({ candidateId, settings, onBack, onEdit, onStudy, onUpload, onDocument, onSettings }: { candidateId: string; settings: WorkspaceSettings; onBack: () => void; onEdit: () => void; onStudy: (record?: ProtocolRecord) => void; onUpload: (study?: ProtocolRecord) => void; onDocument: (id: string) => void; onSettings: () => void }) {
  const [data, setData] = useState<ProtocolData | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [values, setValues] = useState<CommunicationInput | null>(null), [review, setReview] = useState<Communication | null>(null), [confirmed, setConfirmed] = useState(false);
  const load = async () => { try { setData(await auroraRequest<ProtocolData>("/api/aurora/protocol?candidate_id=" + candidateId)); } catch (e) { setError((e as Error).message); } };
  useEffect(() => { void load(); }, [candidateId]); // The parent remounts after an edit or upload.
  const choose = (kind: CommunicationInput["kind"]) => {
    if (!data) return; setError(""); setReview(null); setConfirmed(false);
    setValues({ id: crypto.randomUUID(), candidate_id: candidateId, kind, ...initialMail(kind, data.candidate, settings), document_ids: [], evaluation_ids: [], include_profile: kind === "dossier", responsible: settings.hr_name, consent_reference: "", consent_date: null });
  };
  const prepare = async (event: FormEvent) => {
    event.preventDefault(); if (!values) return; setBusy(true); setError("");
    try { const result = await auroraRequest<{ item: Communication }>("/api/aurora/communications", { method: "POST", body: JSON.stringify(values) }); setReview(result.item); setConfirmed(false); await load(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const action = async (item: Communication, send: boolean) => {
    setBusy(true); setError("");
    try { const result = await auroraRequest<{ item: Communication }>(`/api/aurora/communications/${item.id}`, { method: "POST", body: JSON.stringify(send ? { action: "send", recipient: item.recipient, updated_at: item.updated_at, reviewed: confirmed } : { action: "refresh" }) }); setReview(result.item); await load(); }
    catch (e) { setError((e as Error).message); await load(); } finally { setBusy(false); }
  };
  const toggle = (field: "document_ids" | "evaluation_ids", id: string) => setValues(v => v && ({ ...v, [field]: v[field].includes(id) ? v[field].filter(x => x !== id) : [...v[field], id] }));
  const download = (item: Communication) => { const url = URL.createObjectURL(new Blob([item.subject + "\n\n" + item.final_text], { type: "text/plain;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = "Expediente_Aurora.txt"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  return <>
    <button className="aur-outline" onClick={onBack} disabled={busy}><ArrowLeft size={16} />Volver a candidatos</button>
    <div className="aur-page-head aur-format-title"><div><div className="aur-eyebrow">PROTOCOLO Y EXPEDIENTE</div><h1>{String(data?.candidate.full_name || "Cargando expediente…")}</h1><p>Cada paso, con respaldo. Cada envío, con destinatario.</p></div><button className="aur-outline" onClick={onEdit}>Editar candidato</button></div>
    {error && <div className="aur-banner error" role="alert">{error}</div>}
    {!data ? <button className="aur-secondary" onClick={load}>Cargar expediente</button> : <>
      <div className="aur-protocol-steps">
        <button onClick={() => choose("request_info")}><Mail /><strong>1. Pedir información</strong><small>CV, disponibilidad y requisitos</small></button>
        <button onClick={() => onStudy()}><ClipboardCheck /><strong>2. Registrar estudio</strong><small>Autorización, proveedor y resultado</small></button>
        <button onClick={() => onUpload()}><Upload /><strong>3. Reunir documentos</strong><small>{data.counts.documents} archivos en el expediente</small></button>
        <button onClick={() => choose("dossier")}><Send /><strong>4. Revisar y enviar</strong><small>Selecciona el contenido y el destinatario</small></button>
      </div>
      <AuroraDossierReview data={data} onStudy={onStudy} onUpload={onUpload}/>
      {(!data.connection.configured || data.connection.paused || !settings.contact_email) && <div className="aur-banner">{!data.connection.configured ? "El servicio de correo requiere configuración. Puedes guardar borradores." : data.connection.paused ? "Envíos pausados por el modo de pruebas. Puedes guardar borradores." : "Agrega tu correo de RH para recibir respuestas antes de enviar."}<button onClick={onSettings}>Ir a Configuración</button></div>}
      {review ? <section className="aur-panel aur-protocol-compose" aria-label="Revisión del correo">
        <div className="aur-page-head"><h2>Revisa antes de enviar</h2><span className="aur-status">{mailStatuses[review.status]}</span></div>
        <dl className="aur-mail-address"><dt>Para</dt><dd>{review.recipient}</dd><dt>De</dt><dd>{review.from_address}</dd><dt>Respuestas a</dt><dd>{review.reply_to || "Falta configurar"}</dd><dt>Asunto</dt><dd>{review.subject}</dd><dt>Responsable</dt><dd>{review.responsible}</dd></dl>
        <pre className="aur-mail-preview">{review.final_text}</pre>
        <h3>Adjuntos ({review.attachments.length})</h3>{review.attachments.length ? review.attachments.map(d => <p key={d.id}>{d.name} · {Math.ceil(d.size_bytes / 1024)} KB</p>) : <p>Sin archivos adjuntos.</p>}
        {review.consent_reference && <p className="aur-footnote">Autorización: {review.consent_reference} · {review.consent_date}</p>}
        {review.status === "draft" && <label className="aur-protocol-check"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />Revisé el destinatario, el contenido y los adjuntos; cuento con autorización para este envío.</label>}
        {["sending", "uncertain"].includes(review.status) && <p role="status">Falta confirmar el resultado. No prepares otro envío igual hasta verificarlo con el proveedor.</p>}
        {review.status === "accepted" && <p role="status">El proveedor aceptó el correo. Consulta la entrega para saber si llegó al servidor de destino.</p>}
        {review.status === "failed" && <p role="alert">El proveedor rechazó la solicitud. Revisa la configuración antes de preparar otro correo.</p>}
        <div className="aur-actions"><button className="aur-outline" disabled={busy} onClick={() => { setReview(null); setValues(null); setError(""); }}>Cerrar revisión</button><button className="aur-secondary" onClick={() => download(review)}><Download size={16} />Descargar resumen</button>{review.provider_id && <button className="aur-secondary" disabled={busy} onClick={() => action(review, false)}><RefreshCw size={16} />Consultar entrega</button>}{review.status === "draft" && <button className="aur-primary blue" disabled={busy || !confirmed || !review.reply_to || !data.connection.configured || data.connection.paused} onClick={() => action(review, true)}><Send size={16} />{busy ? "Procesando…" : "Enviar este correo"}</button>}</div>
      </section> : values && <form className="aur-panel aur-protocol-compose" onSubmit={prepare}>
        <h2>{communicationKinds[values.kind]}</h2><div className="aur-form-grid">
          <label className="aur-field">Destinatario<input type="email" required maxLength={254} value={values.recipient} onChange={e => setValues({ ...values, recipient: e.target.value })} /></label>
          <label className="aur-field">Responsable del envío<input required maxLength={200} value={values.responsible} onChange={e => setValues({ ...values, responsible: e.target.value })} /></label>
          <label className="aur-field wide">Asunto<input required maxLength={200} value={values.subject} onChange={e => setValues({ ...values, subject: e.target.value })} /></label>
          <label className="aur-field wide">Mensaje<textarea rows={7} required maxLength={12000} value={values.body} onChange={e => setValues({ ...values, body: e.target.value })} /></label>
          <div className="aur-field wide"><label className="aur-protocol-check"><input type="checkbox" checked={values.include_profile} onChange={e => setValues({ ...values, include_profile: e.target.checked })} />Incluir ficha: nombre, puesto, ubicación, habilidades y experiencia</label></div>
          <fieldset className="aur-field wide"><legend>{values.kind === "request_study" ? "Estudios que solicitas" : "Resultados que incluyes"}</legend>{data.evaluations.length ? data.evaluations.map(e => <label className="aur-protocol-check" key={e.id}><input type="checkbox" checked={values.evaluation_ids.includes(e.id)} disabled={values.kind !== "request_study" && e.status !== "completado"} onChange={() => toggle("evaluation_ids", e.id)} />{label(e.type)} · {label(e.status)}{e.instrument ? " · " + String(e.instrument) : ""}</label>) : <p>Registra primero el estudio con su autorización.</p>}</fieldset>
          <fieldset className="aur-field wide"><legend>Archivos adjuntos · hasta 8 MB en total</legend>{data.documents.length ? data.documents.map(d => <label className="aur-protocol-check" key={d.id}><input type="checkbox" checked={values.document_ids.includes(d.id)} onChange={() => toggle("document_ids", d.id)} />{d.name} · {Math.ceil(d.size_bytes / 1024)} KB</label>) : <p>Aún no hay documentos en este expediente.</p>}</fieldset>
          <label className="aur-field">Referencia de autorización para compartir<input maxLength={1000} required={values.kind !== "request_info" || values.include_profile || !!values.document_ids.length || !!values.evaluation_ids.length} value={values.consent_reference} onChange={e => setValues({ ...values, consent_reference: e.target.value })} placeholder="Documento, folio y alcance autorizado" /></label>
          <label className="aur-field">Fecha de autorización<input type="date" value={values.consent_date || ""} required={values.kind !== "request_info" || values.include_profile || !!values.document_ids.length || !!values.evaluation_ids.length} onChange={e => setValues({ ...values, consent_date: e.target.value || null })} /></label>
        </div><div className="aur-form-footer"><button type="button" className="aur-outline" onClick={() => setValues(null)} disabled={busy}>Cancelar</button><button className="aur-primary blue" disabled={busy}>{busy ? "Preparando…" : "Guardar y revisar correo"}</button></div>
      </form>}
      <div className="aur-settings-grid aur-protocol-detail">
        <section className="aur-panel"><h2><ClipboardCheck size={21} />Estudios ({data.counts.evaluations})</h2><p>Registra el resultado real del responsable y adjunta el informe.</p>{data.evaluations.map(e => <div className="aur-protocol-row" key={e.id}><div><strong>{label(e.type)}</strong><small>{label(e.status)} · {String(e.provider || "Proveedor pendiente")}</small></div><button className="aur-outline" onClick={() => onStudy(e)}>Abrir</button></div>)}<div className="aur-actions"><button className="aur-secondary" onClick={() => onStudy()}><Plus size={15} />Registrar estudio</button><button className="aur-outline" onClick={() => choose("request_study")}><Mail size={15} />Solicitar por correo</button></div></section>
        <section className="aur-panel"><h2><FileText size={21} />Documentos ({data.counts.documents})</h2>{data.documents.map(d => <div className="aur-protocol-row" key={d.id}><div><strong>{d.name}</strong><small>{Math.ceil(d.size_bytes / 1024)} KB</small></div><button className="aur-outline" onClick={() => onDocument(d.id)}>Ver</button></div>)}<button className="aur-secondary" onClick={() => onUpload()}><Upload size={15} />Agregar documento</button></section>
      </div>
      <section className="aur-panel aur-protocol-history"><h2>Correos y solicitudes</h2><p>Solicitar un estudio no lo marca como aplicado ni completado.</p>{data.communications.length ? data.communications.map(item => <div className="aur-protocol-row" key={item.id}><div><strong>{item.subject}</strong><small>{item.recipient} · {mailStatuses[item.status]} · {new Date(item.created_at).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" })}</small></div><button className="aur-outline" onClick={() => { setReview(item); setValues(null); setConfirmed(false); setError(""); }}>Ver correo</button></div>) : <p>Aún no hay solicitudes ni envíos.</p>}{data.counts.communications > data.communications.length && <small>Se muestran los últimos 50 correos.</small>}{(data.counts.documents > data.documents.length || data.counts.evaluations > data.evaluations.length) && <p>Se muestran hasta 200 documentos y estudios. Consulta el resto en las secciones correspondientes.</p>}</section>
    </>}
  </>;
}
