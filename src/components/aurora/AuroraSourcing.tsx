"use client";
import { useEffect, useState, type FormEvent } from "react";
import { professionalSearch } from "@/lib/aurora/sourcing";
import { auroraRequest } from "@/lib/aurora/client";
type Lead = { id: string; full_name: string; professional_title: string; location: string; source_url: string; expires_at: string; candidate_id: string | null };
export default function AuroraSourcing({ readOnly, onCandidate }: { readOnly: boolean; onCandidate: () => void }) {
  const [role, setRole] = useState(""), [location, setLocation] = useState(""), [skills, setSkills] = useState("");
  const [items, setItems] = useState<Lead[]>([]), [total, setTotal] = useState(0), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Lead | null>(null), [message, setMessage] = useState("");
  const links = professionalSearch(role, location, skills);
  const load = async () => { const r = await auroraRequest<{ items: Lead[]; total: number }>("/api/aurora/sourcing"); setItems(r.items); setTotal(r.total); };
  useEffect(() => { void load().catch(e => setError(e.message)); }, []);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = event.currentTarget, p = Object.fromEntries(new FormData(form)); setBusy(true); setError(""); setMessage("");
    try { await auroraRequest("/api/aurora/sourcing", { method: "POST", body: JSON.stringify(p) }); form.reset(); await load(); setMessage("Perfil guardado para revisión."); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const convert = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selected) return; const p = Object.fromEntries(new FormData(event.currentTarget)); setBusy(true); setError("");
    try { await auroraRequest("/api/aurora/sourcing", { method: "PATCH", body: JSON.stringify({ id: selected.id, ...p }) }); setSelected(null); await load(); onCandidate(); setMessage("Candidato incorporado con la referencia de autorización."); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return <section className="aur-panel">
    <h2>Buscar perfiles profesionales externos</h2><p>Abre una búsqueda pública por puesto, ciudad y habilidades. Revisa el perfil en su fuente y registra aquí los datos profesionales que necesitas.</p>
    <div className="aur-form-grid"><label className="aur-field">Puesto<input value={role} onChange={e => setRole(e.target.value)} maxLength={150} /></label><label className="aur-field">Ciudad<input value={location} onChange={e => setLocation(e.target.value)} maxLength={150} /></label><label className="aur-field">Habilidades<input value={skills} onChange={e => setSkills(e.target.value)} maxLength={150} /></label></div>
    <div className="aur-actions"><a className="aur-secondary" href={links.google} target="_blank" rel="noopener noreferrer">Buscar en Google</a><a className="aur-outline" href={links.bing} target="_blank" rel="noopener noreferrer">Buscar en Bing</a></div>
    <p className="aur-footnote">Se abren resultados externos de perfiles profesionales públicos. La disponibilidad depende de cada fuente. Los perfiles guardados caducan a los 90 días; su incorporación a Candidatos requiere autorización registrada.</p>
    {error && <div role="alert" className="aur-banner error">{error}</div>}{message && <p role="status">{message}</p>}
    {!readOnly && <details><summary>Registrar un perfil encontrado</summary><form onSubmit={save}><fieldset disabled={busy} style={{ border: 0, padding: 0 }}><div className="aur-form-grid"><label className="aur-field">Nombre profesional<input name="full_name" required maxLength={200} /></label><label className="aur-field">Puesto o especialidad<input name="professional_title" maxLength={200} /></label><label className="aur-field">Ciudad publicada<input name="location" maxLength={150} /></label><label className="aur-field wide">URL HTTPS del perfil público<input name="source_url" type="url" required maxLength={2000} /></label></div><button className="aur-secondary">Guardar perfil</button></fieldset></form></details>}
    <h3>Perfiles por revisar · {total}</h3>{total > items.length && <p>Se muestran los {items.length} más recientes.</p>}
    {items.map(item => <article className="aur-doc-row" key={item.id}><div><h3>{item.full_name}</h3><p>{item.professional_title} · {item.location}</p><a href={item.source_url} target="_blank" rel="noopener noreferrer">Consultar fuente</a><small> · Caduca {item.expires_at.slice(0, 10)}</small></div>{item.candidate_id ? <span className="aur-status ok">Incorporado</span> : !readOnly && <button className="aur-outline" onClick={() => setSelected(item)}>Incorporar con autorización</button>}</article>)}
    {selected && <form className="aur-panel" onSubmit={convert}><h3>Autorizar incorporación de {selected.full_name}</h3><label className="aur-field">Referencia de la autorización<input name="consent_reference" required maxLength={1000} placeholder="Documento, correo o folio donde consta" /></label><label className="aur-field">Fecha<input name="consent_date" type="date" required /></label><div className="aur-actions"><button className="aur-primary blue" disabled={busy}>Crear candidato</button><button type="button" className="aur-outline" disabled={busy} onClick={() => setSelected(null)}>Cancelar</button></div></form>}
  </section>;
}
