"use client";
/**
 * /dashboard/domenica/planos/[id] — Visor de plano con marcas (Doménica 27 · 11-Oct-2026)
 * Acerca/aleja, toca "Marcar" y luego el punto: queda un pin con pendiente, nota o foto (y si quieres, una actividad asignada).
 * PDFs: se dibuja la primera hoja en el teléfono (pdf.js), sin subir nada extra.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Plus, Minus, MapPin, Camera, Loader2, Check, RotateCcw, Trash2 } from "lucide-react";
import { Hoja, api, useAviso, useBase, etiqueta, campo, boton, ymdLocal } from "@/components/domenica/ui";
import { supabase } from "@/lib/supabase";
import { pdfAImagen } from "@/lib/pdf-imagen";
import { IcoCamara, IcoComparar } from "@/components/domenica/IconosObra";

type Marca = { id: string; x: number; y: number; titulo: string; tipo: string; nota: string | null; foto_url: string | null; tarea_id: string | null; estado: string; creado_nombre: string | null; created_at: string };
type Plano = { id: string; obra_id: string | null; obra_nombre: string | null; nombre: string; url: string; tipo_archivo: string | null };
const COLOR: Record<string, string> = { PENDIENTE: "#d0304a", NOTA: "#0073ea", FOTO: "#a25ddc" };


export default function PlanoVisor() {
  const { id } = useParams<{ id: string }>(); const base = useBase(); const { flash, nodo } = useAviso();
  const [plano, setPlano] = useState<Plano | null>(null); const [marcas, setMarcas] = useState<Marca[]>([]); const [img, setImg] = useState(""); const [err, setErr] = useState("");
  const [zoom, setZoom] = useState(1); const [marcando, setMarcando] = useState(false); const [nueva, setNueva] = useState<{ x: number; y: number } | null>(null); const [ver, setVer] = useState<Marca | null>(null);
  const [verResueltas, setVerResueltas] = useState(false); const [versiones, setVersiones] = useState(false);
  const cargar = useCallback(() => api<{ plano: Plano; marcas: Marca[] }>(`/api/planos/${id}/marcas`)
    .then(async r => {
      setPlano(r.plano); setMarcas(r.marcas);
      if (r.plano.tipo_archivo === "PDF" || r.plano.url.toLowerCase().endsWith(".pdf")) {
        try { setImg(await pdfAImagen(r.plano.url)); setErr(""); }
        catch { setErr("No se pudo abrir el PDF en este teléfono. Súbelo como foto."); }
      } else { setImg(r.plano.url); setErr(""); }
    }).catch((e: unknown) => setErr((e as Error).message)), [id]);
  useEffect(() => { cargar(); }, [cargar]);
  const tocar = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!marcando) return; const r = e.currentTarget.getBoundingClientRect();
    setNueva({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }); setMarcando(false);
  };
  const visibles = marcas.filter(m => verResueltas || m.estado === "ABIERTA");
  const abiertas = marcas.filter(m => m.estado === "ABIERTA").length;

  return (
    <div className="dom-page h-full flex flex-col">
      <div className="px-4 pt-3 pb-2 flex items-center gap-2 border-b border-[var(--d-border)]">
        <Link href="/dashboard/domenica/planos" className="p-2 -m-1 rounded-xl text-[var(--d-link)]" aria-label="Planos"><ArrowLeft className="w-5 h-5" /></Link>
        <div className="flex-1 min-w-0"><div className="text-[15px] font-bold text-[var(--d-text)] truncate">{plano?.nombre || "Plano"}</div><div className="text-[12px] text-[var(--d-muted)] truncate">{plano?.obra_nombre} · {abiertas} pendiente{abiertas === 1 ? "" : "s"}</div></div>
        <button onClick={() => setVersiones(true)} className="rounded-xl px-2.5 py-1.5 text-[12px] font-semibold bg-[var(--d-card-2)] text-[var(--d-text-2)] inline-flex items-center gap-1"><IcoComparar className="w-3.5 h-3.5" color="#0073ea" />Versiones</button>
        <button onClick={() => setVerResueltas(v => !v)} className={`rounded-xl px-2.5 py-1.5 text-[12px] font-semibold ${verResueltas ? "bg-[#0073ea] text-white" : "bg-[var(--d-card-2)] text-[var(--d-text-2)]"}`}>Resueltas</button>
      </div>
      <div className="relative flex-1 overflow-auto bg-[var(--d-card-2)]">
        {err ? <div className="p-6 text-center text-[var(--d-muted)]">{err}</div> : !img ? <div className="p-10 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-[var(--d-muted)]" /></div> : (
          <div className="relative inline-block origin-top-left" style={{ width: `${zoom * 100}%`, minWidth: "100%" }} onClick={tocar}>
            <img src={img} alt={plano?.nombre || "Plano"} className={`block w-full select-none ${marcando ? "cursor-crosshair" : ""}`} draggable={false} />
            {visibles.map(m => (
              <button key={m.id} onClick={e => { e.stopPropagation(); setVer(m); }} className="absolute -translate-x-1/2 -translate-y-full" style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }} aria-label={m.titulo}>
                <span className="block w-8 h-8 rounded-full rounded-br-none rotate-45 border-2 border-white shadow-lg flex items-center justify-center" style={{ background: m.estado === "RESUELTA" ? "#00873f" : COLOR[m.tipo] || "#d0304a" }}>
                  <span className="-rotate-45 text-white text-[13px] font-extrabold">{m.estado === "RESUELTA" ? "✓" : m.tipo === "FOTO" ? <IcoCamara className="w-4 h-4" color="#fff" fondo="#7e3bdd" /> : m.tipo === "NOTA" ? "i" : "!"}</span></span>
              </button>))}
            {nueva && <span className="absolute w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#d0304a] ring-4 ring-[#d0304a]/30 animate-pulse" style={{ left: `${nueva.x * 100}%`, top: `${nueva.y * 100}%` }} />}
          </div>)}
        {marcando && <div className="sticky bottom-4 left-0 right-0 mx-auto w-fit rounded-full bg-[#0f172a] px-4 py-2 text-[13px] font-semibold text-white shadow-lg">Toca el punto del plano</div>}
      </div>
      <div className="px-4 py-3 flex items-center gap-2 border-t border-[var(--d-border)] bg-[var(--d-surface)] mb-[calc(64px+env(safe-area-inset-bottom))] md:mb-0">
        <button onClick={() => setZoom(z => Math.max(1, z - 0.5))} className="w-11 h-11 rounded-xl bg-[var(--d-card-2)] flex items-center justify-center text-[var(--d-text)]" aria-label="Alejar"><Minus className="w-5 h-5" /></button>
        <button onClick={() => setZoom(z => Math.min(4, z + 0.5))} className="w-11 h-11 rounded-xl bg-[var(--d-card-2)] flex items-center justify-center text-[var(--d-text)]" aria-label="Acercar"><Plus className="w-5 h-5" /></button>
        <button onClick={() => setMarcando(m => !m)} className={`flex-1 h-11 rounded-xl inline-flex items-center justify-center gap-1.5 text-[15px] font-bold ${marcando ? "bg-[#0f172a] text-white" : "bg-[#d0304a] text-white"}`}><MapPin className="w-5 h-5" />{marcando ? "Cancelar" : "Marcar un punto"}</button>
      </div>
      {versiones && <Versiones planoId={id} onClose={() => setVersiones(false)} flash={flash} />}
      {nueva && <NuevaMarca planoId={id} pos={nueva} emps={base.emps} onClose={() => setNueva(null)} onSaved={m => { setNueva(null); setMarcas(x => [...x, m]); flash("ok", m.tarea_id ? "Marcado y asignado" : "Marcado"); }} flash={flash} />}
      {ver && <Hoja titulo={ver.titulo} onClose={() => setVer(null)} pie={<div className="flex gap-2">
        <button onClick={async () => { try { const r = await api<{ marca: Marca }>(`/api/planos/marcas/${ver.id}`, "PATCH", { estado: ver.estado === "ABIERTA" ? "RESUELTA" : "ABIERTA" }); setMarcas(x => x.map(m => m.id === ver.id ? r.marca : m)); setVer(null); } catch (e) { flash("err", (e as Error).message); } }} className={`${boton} flex-1 py-3`}>{ver.estado === "ABIERTA" ? <><Check className="w-4 h-4" />Ya quedó</> : <><RotateCcw className="w-4 h-4" />Reabrir</>}</button>
        <button onClick={async () => { if (!window.confirm("¿Quitar esta marca?")) return; try { await api(`/api/planos/marcas/${ver.id}`, "DELETE"); setMarcas(x => x.filter(m => m.id !== ver.id)); setVer(null); } catch (e) { flash("err", (e as Error).message); } }} className="rounded-xl bg-[#d0304a]/10 px-4 text-[var(--d-danger)]" aria-label="Quitar"><Trash2 className="w-5 h-5" /></button></div>}>
        <div className="text-[12.5px] text-[var(--d-muted)]">{ver.tipo === "PENDIENTE" ? "Pendiente" : ver.tipo === "NOTA" ? "Nota" : "Foto"} · {ver.creado_nombre} · {new Date(ver.created_at).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</div>
        {ver.nota && <p className="mt-2 text-[15px] text-[var(--d-text)]">{ver.nota}</p>}
        {ver.foto_url && <img src={ver.foto_url} alt="" className="mt-3 w-full rounded-2xl" />}
        {ver.tarea_id && <Link href={`/dashboard/actividades?abrir=${ver.tarea_id}`} className="mt-3 block rounded-xl bg-[var(--d-card-2)] px-4 py-3 text-[14px] font-semibold text-[var(--d-link)]">Ver la actividad asignada →</Link>}
      </Hoja>}
      {nodo}
    </div>
  );
}

function NuevaMarca({ planoId, pos, emps, onClose, onSaved, flash }: { planoId: string; pos: { x: number; y: number }; emps: { id: string; full_name: string }[]; onClose: () => void; onSaved: (m: Marca) => void; flash: (t: "ok" | "err", m: string) => void }) {
  const [tipo, setTipo] = useState("PENDIENTE"); const [titulo, setTitulo] = useState(""); const [nota, setNota] = useState(""); const [foto, setFoto] = useState<string | null>(null);
  const [asignar, setAsignar] = useState(""); const [fecha, setFecha] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 2); return ymdLocal(d); }); const [busy, setBusy] = useState(false); const [subiendo, setSubiendo] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const guardar = async () => { setBusy(true); try { const r = await api<{ marca: Marca }>(`/api/planos/${planoId}/marcas`, "POST", { ...pos, tipo, titulo, nota, foto_url: foto, asignar_a: tipo === "PENDIENTE" ? asignar : null, fecha }); onSaved(r.marca); } catch (e) { flash("err", (e as Error).message); } finally { setBusy(false); } };
  return (
    <Hoja titulo="¿Qué hay en este punto?" onClose={onClose} pie={<button onClick={guardar} disabled={busy} className={`${boton} w-full py-3`}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}Guardar marca</button>}>
      <div className="grid grid-cols-3 gap-2">{[["PENDIENTE", "Pendiente"], ["NOTA", "Nota"], ["FOTO", "Foto"]].map(([k, l]) => <button key={k} type="button" onClick={() => setTipo(k)} className={`rounded-xl py-3 text-[14px] font-bold ${tipo === k ? "text-white" : "bg-[var(--d-card-2)] text-[var(--d-text-2)]"}`} style={tipo === k ? { background: COLOR[k] } : undefined}>{l}</button>)}</div>
      <label className="block mt-4"><span className={etiqueta}>¿Qué es?</span><input autoFocus value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ej. Falta resane en muro norte" className={campo} /></label>
      <label className="block mt-3"><span className={etiqueta}>Detalle (opcional)</span><textarea value={nota} onChange={e => setNota(e.target.value)} rows={2} className={campo} /></label>
      <input ref={ref} type="file" accept="image/*" capture="environment" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setSubiendo(true); try { const path = `planos/marcas/${Date.now()}.jpg`; const { error } = await supabase.storage.from("expedientes").upload(path, f, { contentType: f.type || "image/jpeg" }); if (error) throw new Error(error.message); setFoto(supabase.storage.from("expedientes").getPublicUrl(path).data.publicUrl); } catch (er) { flash("err", (er as Error).message); } finally { setSubiendo(false); } }} />
      <button type="button" onClick={() => ref.current?.click()} className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[var(--d-card-2)] px-4 py-2.5 text-[13px] font-semibold text-[var(--d-text)]">{subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}{foto ? "Cambiar foto" : "Agregar foto"}</button>
      {foto && <img src={foto} alt="" className="mt-2 h-28 rounded-xl" />}
      {tipo === "PENDIENTE" && <div className="mt-4 rounded-2xl border border-[var(--d-border)] p-3">
        <span className={etiqueta}>¿Quién lo resuelve? (opcional, crea la actividad)</span>
        <select value={asignar} onChange={e => setAsignar(e.target.value)} className={campo}><option value="">Nadie por ahora</option>{emps.map(x => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select>
        {asignar && <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={campo} />}
      </div>}
    </Hoja>
  );
}

type Ver = { id: string; revision: number; url: string; tipo_archivo: string | null; actual: boolean; fecha: string };
/** Versiones del plano: ver historial, comparar dos, subir una nueva (los pendientes abiertos se pasan solos) */
function Versiones({ planoId, onClose, flash }: { planoId: string; onClose: () => void; flash: (t: "ok" | "err", m: string) => void }) {
  const [lista, setLista] = useState<Ver[] | null>(null); const [busy, setBusy] = useState(false); const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { api<{ versiones: Ver[] }>(`/api/planos/${planoId}/version`).then(r => setLista(r.versiones)).catch(e => { flash("err", (e as Error).message); setLista([]); }); }, [planoId, flash]);
  const actual = lista?.find(v => v.actual) || lista?.[0];
  const subir = async (f: File | null) => {
    if (!f) return; if (f.size > 25 * 1024 * 1024) { flash("err", "El archivo pesa más de 25 MB"); return; }
    setBusy(true);
    try {
      const ext = f.type === "application/pdf" ? "pdf" : (f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `planos/version/${planoId}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("expedientes").upload(path, f, { contentType: f.type || undefined, upsert: false });
      if (error) throw new Error(error.message);
      const url = supabase.storage.from("expedientes").getPublicUrl(path).data.publicUrl;
      const r = await api<{ id: string; revision: number; pendientes_pasados: number }>(`/api/planos/${planoId}/version`, "POST", { url });
      flash("ok", `Rev ${r.revision} lista${r.pendientes_pasados ? ` · ${r.pendientes_pasados} pendiente${r.pendientes_pasados === 1 ? "" : "s"} pasaron` : ""}`);
      window.location.href = `/dashboard/domenica/planos/${r.id}/comparar?con=${planoId}`;
    } catch (e) { flash("err", (e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Hoja titulo="Versiones del plano" onClose={onClose} pie={<>
      <input ref={ref} type="file" accept="image/*,application/pdf" className="hidden" onChange={e => { subir(e.target.files?.[0] || null); e.target.value = ""; }} />
      <button onClick={() => ref.current?.click()} disabled={busy} className="w-full rounded-2xl bg-[#0073ea] py-3.5 text-[15px] font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60">{busy ? <Loader2 className="w-5 h-5 animate-spin" /> : null}Subir versión nueva</button></>}>
      {lista === null ? <div className="py-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[var(--d-muted)]" /></div> : (
        <ul className="divide-y divide-[var(--d-border)]">
          {lista.map(v => (
            <li key={v.id} className="py-3 flex items-center gap-3">
              <span className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-[14px] font-bold text-white ${v.actual ? "bg-[#0073ea]" : "bg-[#64748b]"}`}>R{v.revision}</span>
              <div className="flex-1 min-w-0"><div className="text-[15px] font-semibold text-[var(--d-text)]">{v.actual ? "Vigente" : `Rev ${v.revision}`}</div><div className="text-[12px] text-[var(--d-muted)]">{new Date(v.fecha).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}</div></div>
              {actual && v.id !== actual.id && <Link href={`/dashboard/domenica/planos/${actual.id}/comparar?con=${v.id}`} className="shrink-0 rounded-xl bg-[var(--d-card-2)] px-3 py-2 text-[13px] font-bold text-[var(--d-text)]">Comparar</Link>}
              {!v.actual && <Link href={`/dashboard/domenica/planos/${v.id}`} className="shrink-0 text-[13px] font-semibold text-[var(--d-link)]">Ver</Link>}
            </li>))}
          {lista.length <= 1 && <li className="py-3 text-[13px] text-[var(--d-muted)]">Solo hay una versión. Cuando llegue el plano corregido, súbelo aquí y podrás ver qué cambió.</li>}
        </ul>)}
    </Hoja>
  );
}
