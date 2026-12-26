"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download, Eraser, Home, Plus } from "lucide-react";
import AuroraCaptureFields, { initialCaptureValues, type CaptureRow } from "./AuroraCaptureFields";
import AuroraDossierReview from "./AuroraDossierReview";
import { fields, labels, singular, titles } from "@/lib/aurora/fields";
import { RESOURCES, type Resource } from "@/lib/aurora/schema";
import { attachPractice, emptyPractice, practiceDossier, practiceExample, practiceExport, practiceFileText, savePractice, type PracticeRow } from "@/lib/aurora/practice";

const titleOf = (_resource: Resource, row: CaptureRow) => String(row.full_name || row.title || labels[String(row.type)] || row.work_date || "Registro");
export default function AuroraPractice() {
  const [state, setState] = useState(emptyPractice), [resource, setResource] = useState<Resource>("candidates");
  const [values, setValues] = useState<Record<string, unknown>>(() => initialCaptureValues("candidates")), [editingId, setEditingId] = useState<string>();
  const [candidateId, setCandidateId] = useState(""), [target, setTarget] = useState<"candidate_id" | "evaluation_id" | "person_id">("candidate_id"), [recordId, setRecordId] = useState("");
  const [notice, setNotice] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [confirmClear, setConfirmClear] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const urls = useRef(new Set<string>()), epoch = useRef(0);
  const formRef = useRef<HTMLFormElement>(null), uploadRef = useRef<HTMLElement>(null);
  useEffect(() => { const current = urls.current; return () => { current.forEach(url => URL.revokeObjectURL(url)); current.clear(); }; }, []);
  const bundle = Object.fromEntries(RESOURCES.map(key => [key, { items: state.records[key], total: state.records[key].length }])) as Record<Resource, { items: PracticeRow[]; total: number }>;
  const dossier = practiceDossier(state, candidateId);
  const targetRows = state.records[target === "candidate_id" ? "candidates" : target === "person_id" ? "people" : "evaluations"];
  const count = RESOURCES.reduce((total, key) => total + state.records[key].length, 0);
  const releaseUrls = () => { urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current.clear(); };
  const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob); urls.current.add(url);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => { URL.revokeObjectURL(url); urls.current.delete(url); }, 60000);
  };
  const choose = (next: Resource, row?: CaptureRow) => {
    setResource(next); setEditingId(row?.id); setValues(initialCaptureValues(next, row || (next === "evaluations" ? { candidate_id: candidateId } : {}))); setError("");
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const save = (event: FormEvent) => {
    event.preventDefault(); setError("");
    try {
      const saved = savePractice(state, resource, values, new Date(), editingId); setState(saved.state); setEditingId(saved.row.id);
      if (resource === "candidates") { setCandidateId(saved.row.id); setTarget("candidate_id"); setRecordId(saved.row.id); }
      setNotice("Guardado en la práctica. No se creó un registro de operación.");
    } catch (err) { setError((err as Error).message); }
  };
  const attach = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); const form = new FormData(event.currentTarget), file = form.get("file"); if (!(file instanceof File)) return;
    const revision = epoch.current; setBusy(true);
    try { const next = await attachPractice(state, file, target, recordId, String(form.get("category") || "")); if (epoch.current === revision) { setState(next); setFileKey(value => value + 1); setNotice("Archivo agregado a la práctica. Permanece en esta pestaña."); } }
    catch (err) { if (epoch.current === revision) setError((err as Error).message); }
    finally { setBusy(false); }
  };
  const exportDossier = async (format: "pdf" | "docx") => {
    const document = practiceExport(state, candidateId), revision = epoch.current;
    const exporter = await import("@/lib/aurora/export-document");
    const blob = format === "pdf" ? new Blob([new Uint8Array(await exporter.exportPdf(document))], { type: "application/pdf" }) : await exporter.exportWordBlob(document);
    if (epoch.current === revision) download(blob, `SIMULACION_Expediente_Aurora.${format}`);
  };
  const clear = () => {
    epoch.current++; releaseUrls(); setState(emptyPractice()); setValues(initialCaptureValues("candidates")); setResource("candidates"); setEditingId(undefined); setCandidateId(""); setTarget("candidate_id"); setRecordId(""); setError(""); setConfirmClear(false); setFileKey(value => value + 1); setNotice("Práctica vacía: 0 registros y 0 archivos. Los archivos ya descargados permanecen en tu dispositivo.");
  };
  return <div className="aurora aur-practice" data-no-actualizar="">
    <header className="aur-top"><a className="aur-outline" href="/aurora-rh"><Home size={18}/>Ir a Aurora</a><strong>AURORA RH · PRÁCTICA</strong></header>
    <main className="aur-practice-main">
      <div className="aur-page-head"><div><div className="aur-eyebrow">SIMULACIÓN · SOLO DATOS FICTICIOS</div><h1>Ensaya el paso. Conserva el rumbo.</h1><p>Captura, corrige, adjunta y descarga con los mismos campos del trabajo diario.</p></div><button className="aur-outline" disabled={busy} onClick={() => setConfirmClear(true)}><Eraser size={17}/>Borrar práctica</button></div>
      <p className="aur-banner">Este espacio usa solo la memoria de esta pestaña. No guarda en la base, no envía correos ni consulta proveedores. Usa datos y archivos ficticios. Al recargar comienza vacío.</p>
      <p role="status">{count} registros de práctica · {state.documents.length} archivos</p>
      {confirmClear && <section className="aur-panel" aria-label="Confirmar limpieza"><p>Se vaciarán todos los registros y archivos de esta práctica. Las descargas guardadas en tu dispositivo permanecen allí.</p><div className="aur-actions"><button className="aur-outline" onClick={() => setConfirmClear(false)}>Conservar práctica</button><button className="aur-primary" onClick={clear} disabled={busy}>Confirmar borrado de práctica</button></div></section>}
      {notice && <p className="aur-banner success" role="status">{notice}</p>}{error && <p className="aur-banner error" role="alert">{error}</p>}
      <nav className="aur-actions aur-practice-tabs" aria-label="Captura de práctica">{RESOURCES.map(key => <button key={key} className={resource === key ? "aur-primary" : "aur-outline"} aria-current={resource === key ? "page" : undefined} disabled={busy} onClick={() => choose(key)}>{titles[key]} ({state.records[key].length})</button>)}</nav>
      <div className="aur-practice-grid">
        <form ref={formRef} className="aur-panel" onSubmit={save}>
          <div className="aur-page-head"><h2>{editingId ? "Editar " : "Capturar "}{singular[resource]}</h2><button type="button" className="aur-outline" disabled={busy} onClick={() => { setValues(initialCaptureValues(resource, practiceExample(resource, state))); setEditingId(undefined); setError(""); }}>Rellenar ejemplo ficticio</button></div>
          <fieldset disabled={busy}><AuroraCaptureFields resource={resource} values={values} onChange={(key, value) => setValues(old => ({ ...old, [key]: value }))} data={bundle} titleOf={titleOf} editing={!!editingId} autoFocus={false} selectedFields={fields[resource].map(field => field.key === "correction_reason" ? { ...field, hint: "Obligatorio al modificar una jornada de práctica. Este ejercicio no conserva un historial de versiones." } : field)}/></fieldset>
          <div className="aur-form-footer"><button type="button" className="aur-outline" disabled={busy} onClick={() => choose(resource)}><Plus size={16}/>Nuevo registro</button><button className="aur-primary" disabled={busy}>Guardar en práctica</button></div>
        </form>
        <section className="aur-panel" aria-label="Registros de práctica"><h2>Registros de {titles[resource].toLowerCase()}</h2>{state.records[resource].length ? state.records[resource].map(row => <div className="aur-protocol-row" key={row.id}><div><strong>{titleOf(resource, row)}</strong><small>{String(labels[String(row.status || row.stage)] || "Registro ficticio")}</small></div><button className="aur-outline" disabled={busy} onClick={() => choose(resource, row)}>Editar</button></div>) : <p>Aún no hay registros. Rellena un ejemplo o captura datos ficticios.</p>}
        <p className="aur-footnote">Vacante → candidato → estudio → documento → expediente. También puedes practicar persona → jornada → caso. La práctica no valida asistencia, identidad ni resultados de proveedores.</p></section>
      </div>
      <section className="aur-panel" ref={uploadRef} aria-label="Adjuntos de práctica"><h2>Reúne el respaldo.</h2><p>Descarga el archivo de ejemplo y selecciónalo aquí para probar la carga.</p>
        <button className="aur-secondary" onClick={() => download(new Blob([practiceFileText], { type: "text/plain" }), "SIMULACION_Informe_Aurora.txt")}><Download size={16}/>Descargar archivo de prueba</button>
        <form key={fileKey} onSubmit={attach}><fieldset disabled={busy}><div className="aur-form-grid">
          <label className="aur-field">Vincular archivo a<select value={target} onChange={e => { setTarget(e.target.value as typeof target); setRecordId(""); }}><option value="candidate_id">Candidato</option><option value="evaluation_id">Evaluación</option><option value="person_id">Persona</option></select></label>
          <label className="aur-field">Registro de práctica<select required value={recordId} onChange={e => setRecordId(e.target.value)}><option value="">Seleccionar</option>{targetRows.map(row => <option key={row.id} value={row.id}>{titleOf(resource, row)}</option>)}</select></label>
          <label className="aur-field">Archivo ficticio · hasta 4 MB<input type="file" name="file" required accept=".pdf,.jpg,.jpeg,.png,.txt,.docx"/></label><label className="aur-field">Tipo de documento<input name="category" maxLength={100} placeholder="CV, autorización, informe…"/></label>
        </div><div className="aur-form-footer"><button className="aur-primary" disabled={busy}>{busy ? "Agregando…" : "Adjuntar a la práctica"}</button></div></fieldset></form>
        {state.documents.map(doc => <div className="aur-protocol-row" key={doc.id}><div><strong>{doc.name}</strong><small>{doc.category || "Documento"} · {doc.size_bytes} bytes</small></div><button className="aur-outline" onClick={() => download(doc.file, "SIMULACION_" + doc.name)}>Descargar archivo</button></div>)}
      </section>
      <section className="aur-panel"><label className="aur-field">Expediente de candidato<select value={candidateId} onChange={e => setCandidateId(e.target.value)}><option value="">Seleccionar</option>{state.records.candidates.map(row => <option key={row.id} value={row.id}>{String(row.full_name)}</option>)}</select></label></section>
      {dossier && <AuroraDossierReview key={candidateId} data={dossier} onStudy={study => choose("evaluations", study)} onUpload={study => { setTarget("evaluation_id"); setRecordId(study.id); uploadRef.current?.scrollIntoView({ behavior: "smooth" }); }} onExport={exportDossier}/>}
      <p className="aur-footnote">Las descargas llevan la leyenda SIMULACIÓN. Este recorrido prueba captura y exportación en el navegador; no acredita persistencia, correo, proveedores o dispositivos reales.</p>
    </main>
  </div>;
}
