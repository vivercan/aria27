"use client";
import { useEffect, useState, type FormEvent } from "react";
import { institutions } from "@/lib/aurora/connections";
import { csvCell } from "@/lib/aurora/schema";
import { auroraRequest } from "@/lib/aurora/client";
type Item = { institution: string; responsible: string; reference: string; status: string; checked_on: string | null; updated_at: string };
export default function AuroraConnections() {
  const [items, setItems] = useState<Item[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const load = async () => setItems((await auroraRequest<{ items: Item[] }>("/api/aurora/connections")).items);
  useEffect(() => { void load().catch(e => setError(e.message)); }, []);
  const save = async (event: FormEvent<HTMLFormElement>, institution: string, updated_at?: string) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage(""); const values = Object.fromEntries(new FormData(event.currentTarget));
    try { await auroraRequest("/api/aurora/connections", { method: "POST", body: JSON.stringify({ institution, ...values, ...(updated_at ? { updated_at } : {}) }) }); await load(); setMessage("Seguimiento guardado."); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const download = () => {
    const csv = ["institucion,responsable,estado,fecha,referencia", ...institutions.map(p => { const i = items.find(x => x.institution === p.id); return [p.name, i?.responsible, i?.status || "pendiente", i?.checked_on, i?.reference].map(csvCell).join(","); })].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })), a = document.createElement("a"); a.href = url; a.download = "AURORA_seguimiento_institucional.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="aur-panel"><h2>Servicios y trámites externos</h2><p>Accesos oficiales y control de responsables, fechas y acuses. Este registro permite dar seguimiento; no envía trámites ni sincroniza cuentas.</p><button className="aur-secondary" onClick={download}>Exportar seguimiento CSV</button>{error && <div role="alert" className="aur-banner error">{error}</div>}{message && <p role="status">{message}</p>}
    {institutions.map(p => { const item = items.find(x => x.institution === p.id); return <details key={p.id + (item?.updated_at || "new")}><summary>{p.name} · {item?.status.replace("_", " ") || "pendiente"}</summary><p>{p.mode}</p>{p.url && <a className="aur-outline" href={p.url} target="_blank" rel="noopener noreferrer">Abrir portal oficial</a>}<form onSubmit={e => save(e, p.id, item?.updated_at)}><fieldset disabled={busy} style={{ border: 0, padding: 0 }}><div className="aur-form-grid"><label className="aur-field">Responsable<input name="responsible" defaultValue={item?.responsible} maxLength={200} /></label><label className="aur-field">Estado<select name="status" defaultValue={item?.status || "pendiente"}><option value="pendiente">Pendiente</option><option value="en_tramite">En trámite</option><option value="documentado">Documentado con evidencia</option></select></label><label className="aur-field">Fecha de revisión<input name="checked_on" type="date" defaultValue={item?.checked_on || ""} /></label><label className="aur-field wide">Folio, acuse o referencia<textarea name="reference" defaultValue={item?.reference} maxLength={1500} placeholder="Referencia documental. No escribas contraseñas, e.firma ni claves de API." /></label></div><button className="aur-secondary">Guardar seguimiento</button></fieldset></form></details>; })}
    <h3>Exportación de datos</h3><p>Descarga los registros y el inventario de documentos de esta empresa en JSON. Los archivos originales se descargan desde Documentos.</p><a className="aur-outline" href="/api/aurora/backup" download>Exportar datos JSON</a>
  </section>;
}
