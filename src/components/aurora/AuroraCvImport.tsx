"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { extractCv, type ExtractedCv, type CvFields } from "@/lib/aurora/cv";
import { auroraRequest } from "@/lib/aurora/client";
import { saveAuroraRecord } from "@/lib/aurora/save-record";
import { keepDialogFocus } from "@/lib/aurora/dialog-focus";
import AuroraPdfViewer from "./AuroraPdfViewer";
import { AuroraDuplicates } from "./AuroraOperations";
import { useUnsavedGuard } from "./useAuroraDraft";
import styles from "./AuroraOperations.module.css";
type QueueItem = { file: File; candidate: string; document: string; status: "pendiente" | "leyendo" | "revisión" | "guardado" | "omitido" | "error" };

export default function AuroraCvImport({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null), controller = useRef<AbortController | null>(null);
  const fieldPrefix = useId();
  const [queue, setQueue] = useState<QueueItem[]>([]), [index, setIndex] = useState(-1);
  const [result, setResult] = useState<ExtractedCv | null>(null), [fields, setFields] = useState<CvFields | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [error, setError] = useState(""), [reviewed, setReviewed] = useState(false), [candidateId, setCandidateId] = useState("");
  const item = queue[index], file = item?.file;
  const pending = queue.some(q => !["guardado", "omitido"].includes(q.status));
  const canClose = useUnsavedGuard(pending);
  const close = () => { if (!busy && canClose()) onClose(); };
  useEffect(() => { const trigger = document.activeElement as HTMLElement | null; dialog.current?.showModal(); const d = dialog.current; return () => { controller.current?.abort(); d?.close(); trigger?.focus(); }; }, []);
  const read = async (position: number, current = queue) => {
    const entry = current[position]; if (!entry) return;
    setIndex(position); setResult(null); setFields(null); setReviewed(false); setError(""); setBusy(true); setMessage("Abriendo " + entry.file.name + "…"); setCandidateId("");
    setQueue(current.map((q, i) => i === position ? { ...q, status: "leyendo" } : q));
    controller.current = new AbortController();
    try {
      const r = await extractCv(entry.file, setMessage, controller.current.signal); setResult(r); setFields(r.fields); setMessage("Revisa el original y corrige los campos antes de guardar.");
      setQueue(q => q.map((v, i) => i === position ? { ...v, status: "revisión" } : v));
    } catch (e) { setError((e as Error).message); setQueue(q => q.map((v, i) => i === position ? { ...v, status: "error" } : v)); }
    finally { setBusy(false); }
  };
  const selectFiles = (files: File[]) => {
    if (!files.length) return;
    if (files.length > 20 || files.some(f => f.size > 4 * 1024 * 1024) || files.reduce((s, f) => s + f.size, 0) > 80 * 1024 * 1024) { setError("Selecciona hasta 20 CV, de máximo 4 MB cada uno (80 MB por cola)."); return; }
    const next: QueueItem[] = files.map(file => ({ file, candidate: crypto.randomUUID(), document: crypto.randomUUID(), status: "pendiente" }));
    setQueue(next); void read(0, next);
  };
  const advance = async (status: "guardado" | "omitido") => {
    const next = queue.map((q, i) => i === index ? { ...q, status } : q); setQueue(next);
    const nextIndex = next.findIndex(q => q.status === "pendiente");
    if (nextIndex >= 0) await read(nextIndex, next);
    else { setIndex(-1); setFields(null); setResult(null); setCandidateId(""); setMessage("Cola procesada. Revisa los archivos con error o incorpora otro grupo."); }
  };
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (!item || !fields || !reviewed || busy) return;
    setBusy(true); setError("");
    try {
      let id = candidateId;
      if (!id) { setMessage("Guardando candidato…"); const saved = await saveAuroraRecord<{ id: string }>("candidates", fields, item.candidate); id = saved.item.id; setCandidateId(id); }
      setMessage("Adjuntando CV al expediente…");
      const form = new FormData(); form.set("file", item.file); form.set("candidate_id", id); form.set("category", "CV");
      await auroraRequest("/api/aurora/documents", { method: "POST", headers: { "X-Aurora-Request-Id": item.document }, body: form });
      await onDone(); await advance("guardado");
    } catch (e) { setError((e as Error).message + " Reintenta en esta captura: se conserva la referencia del candidato y del archivo."); } finally { setBusy(false); }
  };
  const edit = (key: keyof CvFields, label: string, max: number, multiline = false) => {
    const id = `${fieldPrefix}-${key}`, labelId = id + "-label";
    // Keep a textarea's captured content outside its label's text. The visible
    // caption remains the stable accessible name before and after extraction.
    return <div className={"aur-field" + (multiline ? " wide" : "")} key={key}>
      <label id={labelId} htmlFor={id}>{label}</label>
      {multiline ? <textarea id={id} name={key} aria-labelledby={labelId} value={fields?.[key] || ""} maxLength={max} rows={4} onChange={e => setFields(f => f && ({ ...f, [key]: e.target.value }))} /> : <input id={id} name={key} aria-labelledby={labelId} value={fields?.[key] || ""} type={key === "email" ? "email" : "text"} required={key === "full_name"} maxLength={max} onChange={e => setFields(f => f && ({ ...f, [key]: e.target.value }))} />}
    </div>;
  };
  return <dialog ref={dialog} className="aur-dialog" aria-labelledby="aur-cv-title" onKeyDown={e => keepDialogFocus(e,e.currentTarget)} onCancel={e => { e.preventDefault(); close(); }}>
    <div className="aur-dialog-head"><h2 id="aur-cv-title">Cola de currículums</h2><button className="aur-outline" onClick={close} disabled={busy}>Cerrar</button></div>
    <div className="aur-dialog-body">
      <p>Hasta 20 archivos · PDF, Word, texto o imagen · 4 MB por CV. Se leen uno por uno en este dispositivo y se guardan sólo después de tu revisión. Los archivos pendientes de la cola no se conservan al cerrar la pestaña.</p>
      {!pending && <label className="aur-field">Seleccionar currículums<input type="file" multiple disabled={busy} accept=".pdf,.docx,.txt,.png,.jpg,.jpeg" onChange={e => selectFiles(Array.from(e.target.files || []))} /></label>}
      {!!queue.length && <ol className={styles.queue}>{queue.map((q, i) => <li key={q.candidate}>{q.file.name} · {q.status}{q.status === "error" && !busy && index === -1 && <button className="aur-outline" onClick={() => read(i)}>Reintentar lectura</button>}</li>)}</ol>}
      {message && <p role="status">{message}</p>}{error && <div className="aur-banner error" role="alert">{error}</div>}
      {busy && !fields && <button className="aur-outline" onClick={() => controller.current?.abort()}>Cancelar lectura</button>}
      {file && !busy && item.status==="error" && <button className="aur-outline" onClick={()=>read(index)}>Reintentar lectura</button>}{file && !busy && !candidateId && <button className="aur-outline" onClick={() => advance("omitido")}>Omitir este archivo y continuar</button>}
      {file && result && fields && <div className={styles.split}><div className={styles.preview}><h3>Original · {file.name}</h3><OriginalPreview key={item.document} file={file} result={result} /></div><form onSubmit={save}>
        {result.partial && <div className="aur-banner">La extracción fue parcial. Revisa el documento completo antes de guardar.</div>}
        <AuroraDuplicates email={fields.email} phone={fields.phone} exclude={candidateId || undefined} />
        <fieldset disabled={busy || !!candidateId} style={{ border: 0, padding: 0 }}><div className="aur-form-grid">{edit("full_name", "Nombre completo", 200)}{edit("email", "Correo", 254)}{edit("phone", "Teléfono", 40)}{edit("location", "Ciudad", 150)}{edit("desired_role", "Puesto buscado", 200)}{edit("source", "Procedencia", 300)}{edit("skills", "Habilidades", 3000, true)}{edit("experience", "Experiencia", 4000, true)}</div><label className="aur-field"><span><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} required /> Revisé los datos contra el CV y cuento con autorización para incorporarlo al proceso.</span></label></fieldset>
        <div className="aur-form-footer"><button className="aur-primary blue" disabled={busy || !reviewed}>{busy ? "Guardando…" : candidateId ? "Reintentar adjuntar CV" : "Guardar y continuar"}</button></div>
      </form></div>}
    </div>
  </dialog>;
}
function OriginalPreview({ file, result }: { file: File; result: ExtractedCv }) {
  const picture = useRef<HTMLImageElement>(null), link = useRef<HTMLAnchorElement>(null);
  useEffect(() => { const value = URL.createObjectURL(file); if(picture.current)picture.current.src=value;if(link.current)link.current.href=value; return () => URL.revokeObjectURL(value); }, [file]);
  if (file.type === "application/pdf") return <AuroraPdfViewer blob={file} title={file.name} />;
  // The image is a local File object URL; optimizing it would upload private CV bytes.
  // eslint-disable-next-line @next/next/no-img-element
  return <>{file.type.startsWith("image/") ? <img ref={picture} alt="CV original seleccionado" /> : <><p>Vista de texto extraído. Para comprobar el diseño de Word, abre el original en tu visor de documentos.</p><a ref={link} download={file.name} className="aur-outline">Abrir copia del original seleccionado</a>{result.pages.map(p => <section key={p.page}><h4>Sección {p.page}</h4><pre>{p.text}</pre></section>)}</>}</>;
}
