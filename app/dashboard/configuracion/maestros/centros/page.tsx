"use client";
import { clientLogger } from "@/lib/client-logger";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Plus, MapPin, Edit2, Trash2, Save, X, Loader2 } from "lucide-react";
import Link from "next/link";
import FlashBanner from "@/components/FlashBanner";
import { useFlashMessage } from "@/hooks/useFlashMessage";
import AriaBackButton from "@/components/AriaBackButton";
import EmptyState from "@/components/ui/EmptyState";

interface Centro {
  id: string;
  codigo: string;
  nombre: string;
  direccion: string | null;
  latitud: number | null;
  longitud: number | null;
  radio_metros: number;
  activo: boolean;
}

export default function CentrosPage() {
  const log = clientLogger("CENTROS");
  const { msg, flash, clear } = useFlashMessage();
  const [centros, setCentros] = useState<Centro[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editando, setEditando] = useState<Centro | null>(null);
  const [form, setForm] = useState({ nombre: "", direccion: "", latitud: "", longitud: "", radio_metros: "100" });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});



  function cargar() {
    return (supabase.from("centros_trabajo").select("*").order("nombre")).then(async ({ data, error }) => {
    if (error) { log.error("Error loading centros:", { error: error?.message }); setLoading(false); return; }
    if (data) setCentros(data);
    setLoading(false);

    });
  }

  useEffect(() => { cargar(); }, []);

  const abrirModal = (c?: Centro) => {
    if (c) {
      setEditando(c);
      setForm({ 
        nombre: c.nombre, 
        direccion: c.direccion || "", 
        latitud: c.latitud?.toString() || "", 
        longitud: c.longitud?.toString() || "",
        radio_metros: c.radio_metros?.toString() || "100"
      });
    } else {
      setEditando(null);
      setForm({ nombre: "", direccion: "", latitud: "", longitud: "", radio_metros: "100" });
    }
    setShowModal(true);
  };

  const validar = (): boolean => {
    const errors: Record<string, string> = {};
    if (!form.nombre.trim()) errors.nombre = "El nombre es obligatorio";
    if (form.latitud && (isNaN(parseFloat(form.latitud)) || parseFloat(form.latitud) < -90 || parseFloat(form.latitud) > 90)) {
      errors.latitud = "Latitud debe estar entre -90 y 90";
    }
    if (form.longitud && (isNaN(parseFloat(form.longitud)) || parseFloat(form.longitud) < -180 || parseFloat(form.longitud) > 180)) {
      errors.longitud = "Longitud debe estar entre -180 y 180";
    }
    if (form.radio_metros && (isNaN(parseInt(form.radio_metros)) || parseInt(form.radio_metros) < 1)) {
      errors.radio_metros = "Radio debe ser > 0";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const guardar = async () => {
    if (!validar()) return;

    const datos = {
      nombre: form.nombre.trim(),
      direccion: form.direccion.trim() || null,
      latitud: form.latitud ? parseFloat(form.latitud) : null,
      longitud: form.longitud ? parseFloat(form.longitud) : null,
      radio_metros: parseInt(form.radio_metros) || 100
    };

    if (editando) {
      const { error } = await supabase.from("centros_trabajo").update(datos).eq("id", editando.id);
      if (error) { log.error("Error updating centro:", { error: error?.message }); flash("err", "Error: " + error?.message); return; }
    } else {
      // 10-Oct-2026: el codigo lo asigna la BD (secuencia OBRA-NNN); contar filas generaba codigos repetidos
      if (datos.latitud == null || datos.longitud == null) { flash("err", "La obra necesita ubicación (latitud y longitud) para la geocerca de asistencia"); return; }
      const { error } = await supabase.from("centros_trabajo").insert({ ...datos, estado: "ACTIVA", activo: true });
      if (error) { log.error("Error creating centro:", { error: error?.message }); flash("err", "Error: " + error?.message); return; }
    }
    setShowModal(false);
    cargar();
  };

  return (
    <div className="aria-bg-canon h-full flex flex-col overflow-hidden">
      <FlashBanner msg={msg} className="p-6 pb-0" />
      <div className="flex-none p-6 border-b border-white/[0.08]">
        <AriaBackButton href="/dashboard/configuracion/maestros" />
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Centros de Trabajo</h1>
            <p className="text-[#7f93b0]">Obras con coordenadas GPS para geolocalización</p>
          </div>
          <button onClick={() => abrirModal()} className="flex items-center gap-2 px-4 py-2 bg-[#1E3E7A] hover:bg-[#2A4A8E] text-white font-medium rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.25)]">
            <Plus className="w-4 h-4" /> Nuevo Centro
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="text-center py-12 text-[#7f93b0]"><Loader2 className="w-6 h-6 animate-spin text-aria-accent mx-auto" /></div>
        ) : centros.length === 0 ? (
          <EmptyState
            icon={<MapPin className="w-6 h-6" />}
            title="No hay centros de trabajo"
            description="Agrega obras con coordenadas GPS para el sistema de asistencias."
          />
        ) : (
          <div className="grid gap-4">
            {centros.map(c => (
              <div key={c.id} className="p-4 bg-white/[0.04] border border-white/[0.08] rounded-xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${c.latitud ? "bg-emerald-500/20" : "bg-amber-500/20"}`}>
                      <MapPin className={`w-6 h-6 ${c.latitud ? "text-aria-accent" : "text-amber-400"}`} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-2 py-0.5 bg-white/[0.06] rounded text-[#7f93b0]">{c.codigo}</span>
                        <h3 className="font-semibold text-white">{c.nombre}</h3>
                      </div>
                      {c.direccion && <p className="text-sm text-[#7f93b0]">{c.direccion}</p>}
                      <div className="flex items-center gap-4 mt-1 text-xs text-[#4a6080]">
                        {c.latitud && c.longitud ? (
                          <>
                            <span>📍 {c.latitud.toFixed(6)}, {c.longitud.toFixed(6)}</span>
                            <span>Radio: {c.radio_metros}m</span>
                          </>
                        ) : (
                          <span className="text-amber-400">⚠️ Sin coordenadas GPS</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button onClick={() => abrirModal(c)} className="p-2 hover:bg-white/[0.06] rounded-lg text-[#7f93b0] hover:text-white">
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/60  flex items-center justify-center z-50 p-4">
          <div className="bg-[#0a1628] border border-white/[0.08] rounded-2xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-white">{editando ? "Editar" : "Nuevo"} Centro</h2>
              <button onClick={() => setShowModal(false)} className="p-2 hover:bg-white/[0.06] rounded-lg"><X className="w-5 h-5 text-[#7f93b0]" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-[#7f93b0]">Nombre *</label>
                <input type="text" value={form.nombre} onChange={e => setForm({...form, nombre: e.target.value})}
                  className="w-full mt-1 p-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white" placeholder="" />
                {formErrors.nombre && <p className="text-red-400 text-xs mt-1">{formErrors.nombre}</p>}
              </div>
              <div>
                <label className="text-sm text-[#7f93b0]">Dirección</label>
                <input type="text" value={form.direccion} onChange={e => setForm({...form, direccion: e.target.value})}
                  className="w-full mt-1 p-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-[#7f93b0]">Latitud</label>
                  <input type="text" value={form.latitud} onChange={e => setForm({...form, latitud: e.target.value})}
                    className="w-full mt-1 p-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white" placeholder="" />
                  {formErrors.latitud && <p className="text-red-400 text-xs mt-1">{formErrors.latitud}</p>}
                </div>
                <div>
                  <label className="text-sm text-[#7f93b0]">Longitud</label>
                  <input type="text" value={form.longitud} onChange={e => setForm({...form, longitud: e.target.value})}
                    className="w-full mt-1 p-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white" placeholder="" />
                  {formErrors.longitud && <p className="text-red-400 text-xs mt-1">{formErrors.longitud}</p>}
                </div>
              </div>
              <div>
                <label className="text-sm text-[#7f93b0]">Radio geocerca (metros)</label>
                <input type="number" min="0" value={form.radio_metros} onChange={e => setForm({...form, radio_metros: e.target.value})}
                  className="w-full mt-1 p-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-white" />
                {formErrors.radio_metros && <p className="text-red-400 text-xs mt-1">{formErrors.radio_metros}</p>}
              </div>
              <p className="text-xs text-[#4a6080]">💡 Tip: Abre Google Maps, haz clic derecho en la ubicación y copia las coordenadas</p>
              <button onClick={guardar} className="w-full py-3 bg-[#1E3E7A] hover:bg-[#2A4A8E] text-white font-medium rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.25)] flex items-center justify-center gap-2">
                <Save className="w-4 h-4" /> Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
