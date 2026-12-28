"use client";
import { useState } from "react";
import { Check, CircleAlert, Download, FileText, Upload } from "lucide-react";
import { dossierCoverage, mexicoDay, reviewStudy, type DossierData } from "@/lib/aurora/dossier";
import type { ProtocolRecord } from "@/lib/aurora/protocol";

export default function AuroraDossierReview({ data, onStudy, onUpload, onExport }: {
  data: DossierData; onStudy: (study: ProtocolRecord) => void; onUpload: (study: ProtocolRecord) => void; onExport?: (format: "pdf" | "docx") => Promise<void>;
}) {
  const [busy, setBusy] = useState<"pdf" | "docx" | "zip" | null>(null), [error, setError] = useState("");
  const day = mexicoDay(new Date());
  const reviews = data.evaluations.map(study => reviewStudy(study, data.documents, day));
  const active = reviews.filter(review => !review.cancelled);
  const ready = active.filter(review => review.readyForReview).length;
  const completeCut = dossierCoverage(data);
  const download = async (format: "pdf" | "docx" | "zip") => {
    setBusy(format); setError("");
    try {
      if (onExport && format!=="zip") { await onExport(format); return; }
      const response = await fetch(format==="zip"?"/api/aurora/dossier/archive":"/api/aurora/protocol/export", { method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidate_id: data.candidate.id, ...(format==="zip"?{}:{format}) }) });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "No se pudo descargar el expediente");
      }
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a"); anchor.href = url;
      anchor.download = `Expediente_Aurora_${data.candidate.id}.${format}`;
      document.body.append(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo descargar el expediente"); }
    finally { setBusy(null); }
  };
  return <section className="aur-panel aur-dossier-review" aria-labelledby="aur-dossier-title">
    <div className="aur-page-head"><div><div className="aur-eyebrow">REVISIÓN DOCUMENTAL</div><h2 id="aur-dossier-title">Que cada dato tenga respaldo.</h2>
      <p>{active.length ? `${ready} de ${active.length} estudios activos tienen los campos y un archivo para revisión.` : "Aún no hay estudios activos para revisar."}</p></div>
      <div className="aur-actions"><button className="aur-secondary" disabled={!!busy || !completeCut} onClick={() => download("pdf")}><Download size={16}/>{busy === "pdf" ? "Generando PDF…" : "Expediente PDF"}</button>
        <button className="aur-outline" disabled={!!busy || !completeCut} onClick={() => download("docx")}><FileText size={16}/>{busy === "docx" ? "Generando Word…" : "Expediente Word"}</button>{!onExport&&<button className="aur-outline" disabled={!!busy||!completeCut} onClick={()=>download("zip")}>{busy==="zip"?"Reuniendo originales…":"ZIP con informe y originales"}</button>}</div>
    </div>
    <p className="aur-footnote">Los indicadores revisan campos y vínculos, no la veracidad del contenido. La descarga incluye resultados registrados, fuentes, autorizaciones, índice de archivos y pendientes; el ZIP incorpora informe, índice y originales autorizados (hasta 50 archivos y 32 MB).</p>
    {!completeCut && <p className="aur-banner" role="status">Vista parcial: {data.evaluations.length} de {data.counts.evaluations} estudios y {data.documents.length} de {data.counts.documents} documentos. La exportación está bloqueada para no entregar un expediente incompleto.</p>}
    {error && <p className="aur-banner error" role="alert">{error}</p>}
    {reviews.map((review, index) => <details className="aur-dossier-study" key={review.id}>
      <summary><span>{review.title}<small>{review.status} · {String(data.evaluations[index].provider || "Proveedor pendiente")}</small></span>
        <span className="aur-status">{review.cancelled ? "Cancelado" : review.readyForReview ? "Para revisión humana" : review.missing.length ? `${review.missing.length} campos o vínculos pendientes` : "Falta concluir el estudio"}</span></summary>
      {!review.cancelled && <><ul className="aur-dossier-checks" aria-label={`Campos de ${review.title}`}>
        {review.checks.map(check => <li key={check.key}>{check.present ? <Check size={17} aria-hidden="true"/> : <CircleAlert size={17} aria-hidden="true"/>}<span>{check.label}<small>{check.present ? "Registrado · contenido por revisar" : "Pendiente"}</small></span></li>)}
      </ul><div className="aur-actions"><button className="aur-outline" onClick={() => onStudy(data.evaluations[index])}>Completar registro</button>
        <button className="aur-secondary" onClick={() => onUpload(data.evaluations[index])}><Upload size={16}/>Adjuntar al estudio</button></div></>}
      {review.cancelled && <p>Se conserva en el historial y se excluye del conteo de estudios activos.</p>}
    </details>)}
  </section>;
}
