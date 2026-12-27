"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { extractCv, type ExtractedCv, type CvFields } from "@/lib/aurora/cv";
import { auroraRequest } from "@/lib/aurora/client";

export default function AuroraCvImport({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null), controller = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null), [result, setResult] = useState<ExtractedCv | null>(null);
  const [fields, setFields] = useState<CvFields | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [error, setError] = useState(""), [reviewed, setReviewed] = useState(false), [candidateId, setCandidateId] = useState("");
  const ids = useRef({ candidate: "", document: "" });
  useEffect(() => { dialog.current?.showModal(); const d = dialog.current; return () => { controller.current?.abort(); d?.close(); }; }, []);
  const read = async (selected: File) => {
    setFile(selected); setResult(null); setFields(null); setReviewed(false); setError(""); setBusy(true); setMessage("Abriendo el CV…");
    ids.current = { candidate: crypto.randomUUID(), document: crypto.randomUUID() }; setCandidateId("");
    controller.current = new AbortController();
    try { const r = await extractCv(selected, setMessage, controller.current.signal); setResult(r); setFields(r.fields); setMessage("Revisa el texto y corrige los campos antes de guardar."); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (!file || !fields || !reviewed || busy) return;
    setBusy(true); setError("");
    try {
      let id = candidateId;
      if (!id) {
        setMessage("Guardando candidato…");
        const saved = await auroraRequest<{ item: { id: string } }>("/api/aurora/candidates", { method: "POST", headers: { "X-Aurora-Request-Id": ids.current.candidate }, body: JSON.stringify(fields) });
        id = saved.item.id; setCandidateId(id);
      }
      setMessage("Adjuntando CV al expediente…");
      const form = new FormData(); form.set("file", file); form.set("candidate_id", id); form.set("category", "CV revisado en captura");
      await auroraRequest("/api/aurora/documents", { method: "POST", headers: { "X-Aurora-Request-Id": ids.current.document }, body: form });
      await onDone();
    } catch (e) { setError((e as Error).message + " Puedes reintentar: se conserva la referencia del registro."); } finally { setBusy(false); }
  };
  const edit = (key: keyof CvFields, label: string, max: number, multiline = false) => <label className={"aur-field" + (multiline ? " wide" : "")} key={key}>{label}{multiline ? <textarea value={fields?.[key] || ""} maxLength={max} rows={4} onChange={e => setFields(f => f && ({ ...f, [key]: e.target.value }))} /> : <input value={fields?.[key] || ""} type={key === "email" ? "email" : "text"} required={key === "full_name"} maxLength={max} onChange={e => setFields(f => f && ({ ...f, [key]: e.target.value }))} />}</label>;
  return <dialog ref={dialog} className="aur-dialog" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
    <div className="aur-dialog-head"><h2>Crear candidato desde un CV</h2><button className="aur-outline" onClick={onClose} disabled={busy}>Cerrar</button></div>
    <div className="aur-dialog-body">
      <p>PDF, Word, texto o imagen · hasta 4 MB. La lectura y el reconocimiento se hacen en este dispositivo. El archivo se guarda al confirmar el candidato.</p>
      {!candidateId && <label className="aur-field">Currículum<input type="file" disabled={busy} accept=".pdf,.docx,.txt,.png,.jpg,.jpeg" onChange={e => { if (e.target.files?.[0]) void read(e.target.files[0]); }} /></label>}
      {message && <p role="status">{message}</p>}{error && <div className="aur-banner error" role="alert">{error}</div>}
      {busy && !candidateId && !fields && <button className="aur-outline" onClick={() => controller.current?.abort()}>Cancelar lectura</button>}
      {result && fields && <form onSubmit={save}>
        {result.partial && <div className="aur-banner">La lectura fue parcial. Revisa el documento completo antes de guardar.</div>}
        <details><summary>Ver texto leído · {result.pages.length} páginas o secciones</summary>{result.pages.map(p => <section key={p.page}><h3>Página {p.page} · {p.method === "ocr" ? "Reconocimiento de imagen" : "Texto"}</h3><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 240, overflow: "auto" }}>{p.text}</pre></section>)}</details>
        <fieldset disabled={busy || !!candidateId} style={{ border: 0, padding: 0 }}><div className="aur-form-grid">{edit("full_name", "Nombre completo", 200)}{edit("email", "Correo", 254)}{edit("phone", "Teléfono", 40)}{edit("location", "Ciudad", 150)}{edit("desired_role", "Puesto buscado", 200)}{edit("source", "Procedencia", 300)}{edit("skills", "Habilidades", 3000, true)}{edit("experience", "Experiencia", 4000, true)}</div><label className="aur-field"><span><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} required /> Revisé los datos contra el CV y cuento con autorización para incorporarlo al proceso.</span></label></fieldset>
        <div className="aur-form-footer"><button className="aur-primary blue" disabled={busy || !reviewed}>{busy ? "Guardando…" : candidateId ? "Reintentar adjuntar CV" : "Guardar candidato y CV"}</button></div>
      </form>}
    </div>
  </dialog>;
}
