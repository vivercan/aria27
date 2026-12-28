"use client";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import {healthSummary, type AuroraHealthResult, type HealthState } from "@/lib/aurora/health";
import styles from "./AuroraHealth.module.css";
const labels: Record<HealthState, string> = { ok: "Comprobado", attention: "Requiere atención", pending: "Pendiente de comprobar", error: "No se pudo comprobar" };
const when = (value: string | null) => value ? new Date(value).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short", timeZone: "America/Mexico_City" }) : "Sin ejecución registrada";
export default function AuroraHealth() {
  const [data, setData] = useState<AuroraHealthResult | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    setBusy(true); setError("");
    try { const response = await fetch("/api/aurora/health", { cache: "no-store", signal }); if (!response.ok) throw new Error("No se pudo consultar la salud de Aurora."); setData(await response.json()); }
    catch (err) { if (!(err instanceof DOMException && err.name === "AbortError")) setError("No se pudo consultar. Intenta actualizar."); }
    finally { if (!signal?.aborted) setBusy(false); }
  }, []);
  useEffect(() => { const controller = new AbortController(); void refresh(controller.signal); return () => controller.abort(); }, [refresh]);
  const summary=healthSummary(data);
  return <details className={styles.health}>
    <summary><ShieldCheck size={17} aria-hidden="true"/>Salud de Aurora <span>{summary ? labels[summary] : "Consultar"}</span></summary>
    <div className={styles.body}>
      <button className="aur-outline" type="button" disabled={busy} onClick={() => void refresh()}><RefreshCw size={14} aria-hidden="true"/>{busy ? "Comprobando…" : "Actualizar estado"}</button>
      {error && <p role="alert">{error}</p>}
      {data && <><dl className={styles.grid}>
        <div><dt>Aplicación</dt><dd>{labels[data.app.status]} · {data.app.version}</dd></div>
        <div><dt>Biblioteca archivada</dt><dd>{data.library.documents ?? "—"} documentos · {data.library.sources ?? "—"} fuentes</dd></div>
        <div><dt>Última revisión de fuentes</dt><dd>{when(data.library.last_refresh)} · {labels[data.library.status]}</dd></div>
        <div><dt>Programación diaria</dt><dd>{data.library.scheduled_status === "error" ? "No se pudo comprobar la programación" : data.library.scheduled_observed ? "Ejecución programada reciente comprobada" : "Aún sin ejecución programada reciente comprobada"}</dd></div>
        {data.backup && <><div><dt>Último respaldo completo</dt><dd>{when(data.backup.last_completed)} · {labels[data.backup.status]}</dd></div>
          <div><dt>Fecha de los datos del último respaldo completo</dt><dd>{when(data.backup.snapshot_at || null)}</dd></div>
          <div><dt>Corte más reciente</dt><dd>{data.backup.verified_items}/{data.backup.expected_items} elementos verificados · {data.backup.tables} tablas · {data.backup.files} archivos</dd></div>
          <div><dt>Restauración aislada</dt><dd>{data.backup.restore_status === "error" ? "No se pudo comprobar la restauración" : when(data.backup.restore_verified_at)}</dd></div></>}
      </dl>{data.backup && <p className={styles.note}>{data.backup.scope}</p>}<p className={styles.note}>Consultado: {when(data.checked_at)}. Las pruebas de celular simuladas no acreditan un dispositivo físico.</p></>}
    </div>
  </details>;
}
