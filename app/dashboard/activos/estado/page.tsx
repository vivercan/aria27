"use client";
import { clientLogger } from "@/lib/client-logger";
import React from "react";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Activity, CheckCircle2, AlertTriangle, XCircle, Wrench, Save, Loader2 } from "lucide-react";
import Link from "next/link";
import FlashBanner from "@/components/FlashBanner";
import { useFlashMessage } from "@/hooks/useFlashMessage";
import PageHeader from "@/components/ui/PageHeader";

export default function EstadoActivosPage() {
  const log = clientLogger("ESTADO");
  const [activos, setActivos] = useState<{ id: string; estado: string | null; nombre?: string; name?: string; categoria?: string; category?: string; ubicacion?: string; location?: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("todos");
  const [saving, setSaving] = useState<string | null>(null);
  const { msg, flash, clear } = useFlashMessage();



  function load() {
    return supabase.from("activos").select("*").order("nombre").then(({ data, error }) => {
    if (error) { log.error("Error loading activos:", { error: error?.message }); setLoading(false); return; }
    if (data) setActivos(data);
    setLoading(false);
    });
  }

  useEffect(() => { load(); }, []);

  const cambiarEstado = async (id: string, nuevoEstado: string) => {
    setSaving(id);
    const { error } = await supabase.from("activos").update({ estado: nuevoEstado }).eq("id", id);
    if (error) { log.error("Error updating estado:", { error: error?.message }); flash("err", "Error: " + error?.message); setSaving(null); return; }
    setActivos(prev => prev.map(a => a.id === id ? { ...a, estado: nuevoEstado } : a));
    setSaving(null);
  };

  const estados = activos.reduce((acc, a) => {
    const est = a.estado || "Sin estado";
    acc[est] = (acc[est] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const filtered = filtro === "todos" ? activos : activos.filter(a => (a.estado || "Sin estado") === filtro);

  const getIcon = (estado: string): React.ReactNode => {
    switch(estado?.toLowerCase()) {
      case "bueno": case "activo": return <CheckCircle2 className="w-4 h-4 text-aria-accent" />;
      case "mantenimiento": case "reparacion": return <Wrench className="w-4 h-4 text-amber-400" />;
      case "baja": case "dañado": return <XCircle className="w-4 h-4 text-red-400" />;
      default: return <AlertTriangle className="w-4 h-4 text-[#7f93b0]" />;
    }
  };

  const estadoOptions = ["bueno", "mantenimiento", "reparacion", "baja"];

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="w-8 h-8 animate-spin text-aria-accent" /></div>;

  return (
    <div className="aria-bg-canon space-y-6 max-w-7xl mx-auto">
      <FlashBanner msg={msg} className="mx-6 mt-3" />
      {/* EX-4 18-Abr-2026: PageHeader canónico */}
      <PageHeader
        title="Estado de Activos"
        subtitle={`${activos.length} activos registrados`}
        backHref="/dashboard/activos"
      />
      <div className="pb-4">


        <div className="flex flex-wrap gap-2">
          <button onClick={() => setFiltro("todos")} className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${filtro === "todos" ? "bg-aria-accent-bg text-aria-accent" : "bg-white/[0.04] text-[#7f93b0] hover:bg-white/[0.06]"}`}>
            Todos ({activos.length})
          </button>
        {Object.entries(estados).map(([est, count]) => (
          <button key={est} onClick={() => setFiltro(est)} className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 transition-colors ${filtro === est ? "bg-aria-accent-bg text-aria-accent" : "bg-white/[0.04] text-[#7f93b0] hover:bg-white/[0.06]"}`}>
            {getIcon(est)} {est} ({count as number})
          </button>
        ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-12 text-[#7f93b0]">No hay activos en esta categoría</div>
      ) : (
        <div className="overflow-auto max-h-[65vh] rounded-xl border border-white/[0.08]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[#0c1d38]/90 backdrop-blur text-[#7f93b0] text-xs uppercase">
              <tr>
                <th className="text-left p-3">Activo</th>
                <th className="text-left p-3">Categoría</th>
                <th className="text-left p-3">Ubicación</th>
                <th className="text-left p-3">Estado Actual</th>
                <th className="text-left p-3">Cambiar Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filtered.map(a => (
                <tr key={a.id} className="hover:bg-white/[0.04]">
                  <td className="p-3 text-white font-medium">{a.nombre || a.name || "—"}</td>
                  <td className="p-3 text-[#7f93b0]">{a.categoria || a.category || "—"}</td>
                  <td className="p-3 text-[#7f93b0]">{a.ubicacion || a.location || "—"}</td>
                  <td className="p-3">{getIcon(a.estado || "")} <span className="ml-1 text-white">{a.estado || "Sin estado"}</span></td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <select
                        value={a.estado || "—"}
                        onChange={(e) => cambiarEstado(a.id, e.target.value)}
                        className="bg-[#0f2448] text-white text-xs rounded px-2 py-1.5 border border-white/[0.08]"
                        disabled={saving === a.id}
                      >
                        <option value="">Seleccionar...</option>
                        {estadoOptions.map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                      {saving === a.id && <Loader2 className="w-4 h-4 animate-spin text-aria-accent" />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

