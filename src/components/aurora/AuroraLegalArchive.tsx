"use client";
import { useEffect, useState } from "react";
import { auroraRequest } from "@/lib/aurora/client";
import { jurisdictions } from "@/lib/aurora/jurisdictions";
import type { ArchivedDocument, ArchivedAuthority, LegalHit } from "@/lib/aurora/legal-catalog";

type Nom = { id: string; code: string; title: string; status: string; dof_date: string | null; scope: string; notes: string; source_url: string };
type Article = { id: string; document_id: string; article_number: string; title: string; section: string; occurrence: number; text?: string; source_url?: string };
type Salary = { id: string; year: number; zone: string; amount: number; effective_from: string; source_url: string; notes: string };
type Overtime = { id: string; year: number; double_hours: number; triple_hours: number; max_per_day: number; max_days_per_week: number; max_combined: number; source_url: string; notes: string };
type Termination = { id: string; case: string; articles: string[]; conditions: string; source_url: string };
type Result = { items?: (ArchivedDocument | ArchivedAuthority | LegalHit | Nom | Article)[]; document?: ArchivedDocument; item?: Article; total?: number; next?: number | null; salary?: Salary[]; overtime?: Overtime[]; termination?: Termination[] };
const source = (url: string) => <a href={url} target="_blank" rel="noopener noreferrer">Fuente oficial ↗</a>;
const date = (v: string | null) => v ? v.slice(0, 10) : "No determinada";
const typeNames: Record<string, string> = { centro_conciliacion: "Centro de Conciliación", tribunal: "Tribunal", junta: "Junta · transición", inspeccion: "Inspección" };

export default function AuroraLegalArchive({ query, clearQuery }: { query: string; clearQuery: () => void }) {
  const [mode, setMode] = useState("documents"), [entity, setEntity] = useState("");
  const [selection, setSelection] = useState<{ mode: "document" | "article"; id: string } | null>(null);
  const [article, setArticle] = useState(""), [offset, setOffset] = useState(0);
  const [data, setData] = useState<Result>({}), [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [previousQuery, setPreviousQuery] = useState(query);
  if (previousQuery !== query) { setPreviousQuery(query); setSelection(null); setOffset(0); }
  const active = selection?.mode || (query.trim() ? "search" : mode);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true); setError(""); setData({});
      const p = new URLSearchParams({ mode: active, offset: String(offset) });
      if (selection) p.set("id", selection.id);
      if (active === "search") p.set("q", query);
      if (active === "document" && article.trim()) p.set("article", article.trim());
      if (active === "authorities" && entity) p.set("entity", jurisdictions[entity as keyof typeof jurisdictions]);
      if (active === "documents" && entity) p.set("jurisdiction", entity === "MX" ? "MX" : "MX-" + entity);
      auroraRequest<Result>("/api/aurora/legal?" + p, { signal: controller.signal }).then(v => { if (!controller.signal.aborted) setData(v); })
        .catch(e => { if (!controller.signal.aborted) setError(e.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, active === "search" || article ? 350 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [active, selection, query, article, entity, offset, reload]);
  const choose = (value: string) => { clearQuery(); setMode(value); setSelection(null); setOffset(0); setArticle(""); setEntity(""); };
  const open = (value: "document" | "article", id: string) => { setSelection({ mode: value, id }); setOffset(0); setArticle(""); };
  return <section>
    <h2 className="aur-knowledge-title">Archivo legal de Aurora</h2>
    <p className="aur-footnote">Textos originales, modelos y datos con fuente. Todos pendientes de revisión por abogado. Las versiones históricas se conservan; su presencia no acredita vigencia actual.</p>
    <div className="aur-filter-chips">{[["documents", "Textos y artículos"], ["noms", "NOM de seguridad y salud"], ["authorities", "Autoridades"], ["rules", "Tablas y terminación"]].map(([id, label]) => <button key={id} aria-pressed={active === id} onClick={() => choose(id)}>{label}</button>)}</div>
    {(active === "documents" || active === "authorities") && <label className="aur-field">Ámbito<select className="aur-select" aria-label="Ámbito del archivo" value={entity} onChange={e => { setEntity(e.target.value); setOffset(0); }}><option value="">Todos</option>{Object.entries(jurisdictions).filter(([k]) => active !== "authorities" || k !== "MX").map(([k, name]) => <option value={k} key={k}>{name}</option>)}</select></label>}
    {selection && <button className="aur-outline" onClick={() => { setSelection(null); setOffset(0); setArticle(""); }}>Volver a resultados</button>}
    {active === "document" && <label className="aur-field">Número de artículo<input aria-label="Número de artículo" value={article} placeholder="162, 39-A…" maxLength={30} onChange={e => { setArticle(e.target.value); setOffset(0); }} /></label>}
    {loading && <p role="status">Consultando el archivo…</p>}
    {error && <div className="aur-banner error" role="alert">{error}<button onClick={() => setReload(v => v + 1)}>Reintentar</button></div>}
    {!loading && !error && active === "search" && <><p>{data.items?.length || 0} coincidencias por contenido · máximo 60. Refina la consulta si es necesario.</p><div className="aur-legal-list">{(data.items as LegalHit[] || []).map((r, i) => <article className="aur-law-card" key={r.record_id + i}><div><small>{r.kind}</small><h3>{r.title}</h3><p>{r.excerpt}</p><div className="aur-actions">{["articulo", "documento"].includes(r.kind) && <button className="aur-outline" onClick={() => open(r.kind === "articulo" ? "article" : "document", r.record_id)}>Leer texto archivado</button>}{source(r.source_url)}</div></div></article>)}</div></>}
    {!loading && !error && active === "documents" && <div className="aur-legal-list">{(data.items as ArchivedDocument[] || []).map(d => <article className="aur-law-card" key={d.id}><div><small>{d.jurisdiction} · NO REVISADO</small><h3>{d.title}</h3><p>Reforma declarada: {date(d.last_amendment)} · Descarga: {date(d.fetched_at)}</p><details><summary>Alcance y trazabilidad</summary><p>{d.notes}</p><p>SHA-256: {d.content_hash}</p><p>Entrada en vigor: {date(d.effective_date)} · OCR: {d.ocr ? "sí" : "no"}</p></details><div className="aur-actions"><button className="aur-outline" onClick={() => open("document", d.id)}>Leer artículos</button><a href={"/api/aurora/legal/download?kind=document&id=" + d.id}>Original archivado</a>{source(d.source_url)}</div></div></article>)}</div>}
    {!loading && !error && active === "document" && data.document && <section className="aur-panel"><h3>{data.document.title}</h3><p>{data.document.notes}</p><p>Reforma declarada: {date(data.document.last_amendment)} · Descarga: {date(data.document.fetched_at)} · No revisado</p><div className="aur-actions"><a href={"/api/aurora/legal/download?kind=document&id=" + data.document.id}>Descargar original</a>{source(data.document.source_url)}</div>{(data.items as Article[] || []).map(a => <button className="aur-protocol-row" key={a.id} onClick={() => open("article", a.id)}><span>Artículo {a.article_number} · {a.section === "principal" ? "Texto principal" : "Historial o transitorio"} · aparición {a.occurrence}</span></button>)}{!data.items?.length && <p>No hay artículos con ese número. El original completo sigue disponible; algunos manuales se conservan sin dividir.</p>}</section>}
    {!loading && !error && active === "article" && data.item && <section className="aur-panel"><h3>Artículo {data.item.article_number}</h3><p>{data.item.section === "principal" ? "Texto principal" : "Historial o transitorio"} · No revisado. La extracción puede conservar encabezados o errores del OCR.</p><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "inherit" }}>{data.item.text}</pre><div className="aur-actions"><button className="aur-outline" onClick={() => open("document", data.item!.document_id)}>Ver documento y otras versiones del artículo</button>{data.item.source_url && source(data.item.source_url)}</div></section>}
    {!loading && !error && active === "authorities" && <div className="aur-templates-grid">{(data.items as ArchivedAuthority[] || []).map(a => <article className="aur-template-card" key={a.id}><small>{a.entity} · {typeNames[a.type] || a.type}</small><h3>{a.name}</h3><p>{a.address || "Domicilio no publicado en la fuente"}</p><p>{a.phone || "Teléfono no publicado en la fuente"}</p><p>{a.competence} · {a.status}</p><small>Consulta de fuente: {date(a.verified_at)}. No acredita atención o competencia para un caso concreto.</small><div className="aur-actions">{source(a.source_url)}</div></article>)}</div>}
    {!loading && !error && active === "noms" && <><p>{data.items?.length || 0} fichas con estado documentado en la fuente.</p><div className="aur-templates-grid">{(data.items as Nom[] || []).map(n => <article className="aur-template-card" key={n.id}><small>{n.code} · {n.status} · No revisado</small><h3>{n.title}</h3><p>DOF: {date(n.dof_date)}</p><details><summary>Ámbito y notas de la fuente</summary><p>{n.scope}</p><p>{n.notes}</p></details>{source(n.source_url)}</article>)}</div></>}
    {!loading && !error && active === "rules" && <><p>Datos de referencia. Esta vista no ejecuta cálculos ni determina una liquidación.</p><h3>Salarios mínimos</h3><div className="aur-templates-grid">{data.salary?.map(s => <article className="aur-template-card" key={s.id}><h3>{s.year} · {s.zone === "general" ? "Zona general" : "Frontera norte"}</h3><p>${Number(s.amount).toFixed(2)} MXN diarios · desde {date(s.effective_from)}</p><p>{s.notes}</p>{source(s.source_url)}</article>)}</div><h3>Horas extraordinarias por año</h3><div className="aur-templates-grid">{data.overtime?.map(o => <article className="aur-template-card" key={o.id}><h3>{o.year}</h3><p>{o.double_hours} dobles · {o.triple_hours} triples. Máximos: {o.max_per_day} h/día, {o.max_days_per_week} días/semana, {o.max_combined} h/día en total entre jornada ordinaria y extraordinaria.</p><p>{o.notes}</p>{source(o.source_url)}</article>)}</div><h3>Supuestos de terminación</h3><div className="aur-templates-grid">{data.termination?.map(t => <article className="aur-template-card" key={t.id}><h3>{t.case.replace(/_/g, " ")}</h3><p>Artículos: {t.articles.join(", ")}</p><p>{t.conditions}</p>{source(t.source_url)}</article>)}</div></>}
    {!loading && data.total !== undefined && <p className="aur-footnote">{data.items?.length ? offset + 1 : 0}–{offset + (data.items?.length || 0)} de {data.total}</p>}
    {!loading && (offset > 0 || data.next != null) && <div className="aur-actions">{offset > 0 && <button className="aur-outline" onClick={() => setOffset(Math.max(0, offset - 36))}>Anterior</button>}{data.next != null && <button className="aur-outline" onClick={() => setOffset(data.next!)}>Siguiente</button>}</div>}
  </section>;
}
