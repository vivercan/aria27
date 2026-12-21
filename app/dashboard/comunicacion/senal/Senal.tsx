"use client";
import { useBrowserStorage } from "@/lib/browser-state";
import { useCallback, useEffect, useState } from "react";
import {
  herramientas,
  novedadesDe,
  recientes,
  tipos,
  type Herramienta,
  type Novedad,
} from "./catalogo";
import styles from "./senal.module.css";

const ext = { target: "_blank", rel: "noopener noreferrer" };
const fuentes = herramientas.filter((h) => h.repo);
type Preferencias = { intereses: string[]; marcadas: string[] };
const inicial: Preferencias = { intereses: [], marcadas: [] };
function fecha(d: string) {
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(d));
}

export default function Senal({ preferenceKey }: { preferenceKey: string }) {
  const key = preferenceKey + ".herramientas";
  const [vista, vistaA] = useState("Explorar");
  const [tipo, tipoA] = useState("Todas");
  const [storedPrefs, savePrefs] = useBrowserStorage(key, "null");
  let prefs = inicial;
  try {
    const parsed: unknown = JSON.parse(storedPrefs);
    if (parsed && typeof parsed === "object" && "intereses" in parsed && "marcadas" in parsed &&
        Array.isArray(parsed.intereses) && parsed.intereses.every(x => typeof x === "string") &&
        Array.isArray(parsed.marcadas) && parsed.marcadas.every(x => typeof x === "string")) {
      prefs = { intereses: parsed.intereses, marcadas: parsed.marcadas };
    }
  } catch { /* Invalid saved preferences use the defaults. */ }
  const [extra, extraA] = useState<Novedad[]>([]);
  const [estado, estadoA] = useState("");
  const [ocupado, ocupadoA] = useState(true);
  function guardar(p: Preferencias) { savePrefs(JSON.stringify(p)); }
  const actualizar = useCallback(() => {
    return (Promise.allSettled(fuentes.map(novedadesDe))).then(async (rs) => {
    const ok = rs.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const nuevas = ok.flat();
    if (ok.length) {
      extraA((prev) =>
        ok.length === fuentes.length ? nuevas : [...prev, ...nuevas],
      );
    }
    estadoA(
      ok.length === fuentes.length
        ? "Fuentes oficiales consultadas"
        : ok.length
          ? "Consulta parcial; se conserva la selección verificada."
          : "Fuentes sin conexión; se conserva la selección verificada.",
    );
    ocupadoA(false);

    });
  }, []);
  useEffect(() => {
    void actualizar();
  }, [actualizar]);
  const novedades = recientes(extra);
  const paraMi = vista === "Para mí";
  const afinidad = (h: Herramienta) =>
    (prefs.marcadas.includes(h.id) ? 10 : 0) +
    (prefs.intereses.includes(h.tipo) ? 3 : 0);
  const lista = herramientas
    .filter((h) => tipo === "Todas" || h.tipo === tipo)
    .sort((a, b) => (paraMi ? afinidad(b) - afinidad(a) : 0));
  const visibles = novedades.filter((n) => lista.some((h) => h.id === n.id));
  const esFiltrada = tipo !== "Todas";
  function ficha(h: Herramienta) {
    const marcada = prefs.marcadas.includes(h.id);
    return (
      <article key={h.id}>
        <small>
          {h.tipo} · {h.editor}
        </small>
        <h3>{h.nombre}</h3>
        <p>{h.funcion}</p>
        <div className={styles.prueba}>
          <strong>Primera prueba</strong>
          <p>{h.prueba}</p>
        </div>
        <div className={styles.links}>
          <a href={h.url} {...ext}>
            {h.accion}
          </a>
          <button
            aria-pressed={marcada}
            onClick={() =>
              guardar({
                ...prefs,
                marcadas: marcada
                  ? prefs.marcadas.filter((id) => id !== h.id)
                  : [...prefs.marcadas, h.id],
              })
            }
          >
            {marcada ? "✓ Me sirve" : "Me sirve"}
          </button>
        </div>
      </article>
    );
  }
  return (
    <div className={styles.page}>
      <main className={styles.wrap}>
        <header className={styles.head}>
          <h1>
            Señal<span>.</span>
          </h1>
          <nav aria-label="Vistas de Señal">
            {["Explorar", "Para mí"].map((v) => (
              <button
                key={v}
                aria-pressed={vista === v}
                onClick={() => {
                  vistaA(v);
                  tipoA("Todas");
                }}
              >
                {v}
              </button>
            ))}
          </nav>
        </header>
        <div className={styles.intro}>
          <small>Inteligencia artificial aplicada</small>
          <h2>Herramientas para probar</h2>
          <p>
            Skills, utilerías y plataformas con una prueba concreta para tu
            trabajo.
          </p>
        </div>
        {!paraMi && !esFiltrada && novedades.length > 0 && (
          <aside className={styles.destacada}>
            <small>Novedad para probar · {fecha(novedades[0].fecha)}</small>
            <h3>
              {herramientas.find((h) => h.id === novedades[0].id)?.nombre}{" "}
              {novedades[0].version}
            </h3>
            <p>{novedades[0].cambio}</p>
            <a href={novedades[0].enlace} {...ext}>
              Ver el anuncio oficial
            </a>
          </aside>
        )}
        {paraMi && (
          <fieldset>
            <legend>Qué quieres priorizar</legend>
            {tipos.map((t) => (
              <button
                key={t}
                aria-pressed={prefs.intereses.includes(t)}
                onClick={() =>
                  guardar({
                    ...prefs,
                    intereses: prefs.intereses.includes(t)
                      ? prefs.intereses.filter((x) => x !== t)
                      : [...prefs.intereses, t],
                  })
                }
              >
                {t}
              </button>
            ))}
          </fieldset>
        )}
        <div
          className={styles.toolbar}
          role="group"
          aria-label="Filtrar herramientas"
        >
          {["Todas", ...tipos].map((t) => (
            <button key={t} aria-pressed={t === tipo} onClick={() => tipoA(t)}>
              {t}
            </button>
          ))}
        </div>
        <section aria-label="Herramientas">
          <div className={styles.grid}>{lista.map(ficha)}</div>
        </section>
        <section className={styles.news}>
          <div className={styles.head}>
            <div>
              <small>Últimos 45 días</small>
              <h2>Lanzamientos con uso práctico</h2>
            </div>
            <button disabled={ocupado} onClick={() => { ocupadoA(true); void actualizar(); }}>
              {ocupado ? "Consultando…" : "Actualizar"}
            </button>
          </div>
          <p role="status" className={styles.meta}>
            {estado || "Selección verificada"} · {fuentes.length} proyectos con
            seguimiento de versiones
          </p>
          {visibles.map((n) => {
            const h = herramientas.find((h) => h.id === n.id)!;
            return (
              <article key={n.enlace}>
                <div>
                  <small>{fecha(n.fecha)}</small>
                  <h3>
                    {h.nombre} <span>{n.version}</span>
                  </h3>
                  <p>{n.cambio}</p>
                </div>
                <a {...ext} href={n.enlace}>
                  Notas oficiales
                </a>
              </article>
            );
          })}
          {!visibles.length && (
            <p>
              {esFiltrada
                ? "Sin lanzamientos relevantes recientes para este filtro."
                : "Sin lanzamientos relevantes verificados en este periodo."}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
