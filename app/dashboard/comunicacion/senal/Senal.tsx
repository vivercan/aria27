"use client";

import { useCallback, useEffect, useState } from "react";
import {
  catalogo,
  hilo,
  iniciales,
  portada,
  recientes,
  temas,
  youtube,
  type Video,
} from "./catalogo";
import styles from "./senal.module.css";

type Prefs = { intereses: string[]; afinidad: Record<string, string> };
const base: Prefs = { intereses: iniciales, afinidad: {} };
const externos = { target: "_blank", rel: "noopener noreferrer" };
const numero = (n: number) => n.toLocaleString("es-MX");
const imagen = (v: Video) => `https://i.ytimg.com/vi/${v.vid}/hqdefault.jpg`;
const puntos = (v: Video) =>
  `${numero(v.points)} puntos del hilo · ${numero(v.comments)} comentarios`;

export default function Senal({ preferenceKey }: { preferenceKey: string }) {
  const [prefs, setPrefs] = useState<Prefs>(base);
  const [feed, setFeed] = useState<Video[]>([]);
  const [personal, setPersonal] = useState(false);
  const [tema, setTema] = useState("Todos");
  const [orden, setOrden] = useState("puntos");
  const [limite, setLimite] = useState(9);
  const [cargando, setCargando] = useState(false);
  const [estado, setEstado] = useState("Selección inicial");

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(preferenceKey) || "null");
      if (
        p &&
        Array.isArray(p.intereses) &&
        p.afinidad &&
        typeof p.afinidad === "object"
      )
        setPrefs(p);
    } catch {
      /* El catálogo también funciona sin almacenamiento local. */
    }
  }, [preferenceKey]);

  const actualizar = useCallback(async () => {
    setCargando(true);
    const consultas = await Promise.allSettled(
      ["youtube.com", "youtu.be"].map(recientes),
    );
    const buenas = consultas.flatMap((r) =>
      r.status === "fulfilled" ? [r.value] : [],
    );
    if (buenas.length) {
      setFeed((prev) =>
        buenas.length === 2 ? buenas.flat() : [...prev, ...buenas.flat()],
      );
      setEstado(
        buenas.length === 2
          ? "Actualizado a las " +
              new Date().toLocaleTimeString("es-MX", {
                hour: "2-digit",
                minute: "2-digit",
              })
          : "Actualización parcial",
      );
    } else
      setEstado(
        "Hacker News no respondió. Puedes consultar la selección disponible.",
      );
    setCargando(false);
  }, []);
  useEffect(() => {
    void actualizar();
  }, [actualizar]);

  function guardar(p: Prefs) {
    setPrefs(p);
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(p));
    } catch {
      /* Solo durante esta sesión. */
    }
  }
  function afinidad(v: Video) {
    return (
      (prefs.intereses.includes(v.tag) ? 3 : 0) +
      Math.min(
        8,
        Object.values(prefs.afinidad).filter((t) => t === v.tag).length * 2,
      )
    );
  }
  function botonAfinidad(v: Video) {
    const marcada = Boolean(prefs.afinidad[v.vid]);
    return (
      <button
        aria-pressed={marcada}
        onClick={() => {
          const cambio = { ...prefs.afinidad };
          if (marcada) delete cambio[v.vid];
          else cambio[v.vid] = v.tag;
          guardar({ ...prefs, afinidad: cambio });
        }}
      >
        {marcada ? "✓ Afinidad marcada" : "+ Más como este"}
      </button>
    );
  }
  function cambiarVista(value: boolean) {
    setPersonal(value);
    setTema("Todos");
    setLimite(9);
  }
  const todos = catalogo(feed);
  const destacado = personal
    ? [...todos]
        .filter((v) => v.about)
        .sort((a, b) => afinidad(b) - afinidad(a) || b.points - a.points)[0]
    : portada;
  const videos = todos
    .filter((v) =>
      tema === "Todos" ? v.vid !== destacado.vid : v.tag === tema,
    )
    .sort(
      (a, b) =>
        (personal ? afinidad(b) - afinidad(a) : 0) ||
        (orden === "fecha"
          ? b.date.localeCompare(a.date)
          : b.points - a.points),
    );

  return (
    <div className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.head}>
          <h1>
            Señal<span>.</span>
          </h1>
          <nav aria-label="Vistas de Señal">
            <button
              aria-pressed={!personal}
              onClick={() => cambiarVista(false)}
            >
              Explorar
            </button>
            <button aria-pressed={personal} onClick={() => cambiarVista(true)}>
              Para mí
            </button>
          </nav>
        </header>
        <section className={styles.hero}>
          <div>
            <small>
              {personal ? "Para ti" : "En portada"} / {destacado.tag}
            </small>
            <h2>{destacado.title}</h2>
            <p>{destacado.about}</p>
            <div className={styles.links}>
              <a
                className={styles.ver}
                href={youtube(destacado.vid)}
                {...externos}
              >
                Ver en YouTube
              </a>
              <a href={hilo(destacado.id)} {...externos}>
                Leer el hilo
              </a>
              {botonAfinidad(destacado)}
            </div>
            <p className={styles.meta}>
              {puntos(destacado)} · {destacado.author}
            </p>
          </div>
          <a
            href={youtube(destacado.vid)}
            {...externos}
            aria-label={"Ver " + destacado.title}
          >
            <img src={imagen(destacado)} alt="" />
          </a>
        </section>
        {destacado.id === portada.id && (
          <div className={styles.fuentes}>
            <a href={hilo("42954327")} {...externos}>
              Karpathy explica para quién hizo la charla
            </a>
            <a href={hilo("47002572")} {...externos}>
              Por qué la recomienda romanhn
            </a>
          </div>
        )}
        <section>
          <div className={styles.cabecera}>
            <h2>{personal ? "Para mí" : "Lo más recomendado"}</h2>
            <button onClick={actualizar} disabled={cargando}>
              {cargando ? "Consultando…" : "Actualizar"}
            </button>
          </div>
          {personal && (
            <fieldset>
              <legend>Prioriza tus temas</legend>
              {temas.map((t) => (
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
          <div className={styles.toolbar}>
            <div role="group" aria-label="Filtrar por tema">
              {["Todos", ...temas].map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setTema(t);
                    setLimite(9);
                  }}
                  aria-pressed={tema === t}
                >
                  {t}
                </button>
              ))}
            </div>
            <select
              aria-label="Ordenar videos"
              value={orden}
              onChange={(e) => {
                setOrden(e.target.value);
                setLimite(9);
              }}
            >
              <option value="puntos">Más votados</option>
              <option value="fecha">Más recientes</option>
            </select>
          </div>
          <p className={styles.meta} role="status">
            {videos.length} videos en la lista · {estado}
          </p>
          <div className={styles.grid}>
            {videos.slice(0, limite).map((v) => (
              <article key={v.vid}>
                <a
                  href={youtube(v.vid)}
                  {...externos}
                  aria-label={"Ver " + v.title}
                >
                  <img src={imagen(v)} alt="" loading="lazy" />
                </a>
                <div>
                  <small>{v.tag}</small>
                  <h3>
                    <a href={youtube(v.vid)} {...externos}>
                      {v.title}
                    </a>
                  </h3>
                  {v.about && <p>{v.about}</p>}
                  <details>
                    <summary>Por qué aparece</summary>
                    <p>
                      {v.why ||
                        `El hilo que compartió ${v.author} reunió ${numero(v.points)} puntos.`}
                    </p>
                  </details>
                  <p className={styles.meta}>
                    {puntos(v)}
                    <br />
                    {v.author} · {v.date}
                  </p>
                  <div className={styles.links}>
                    <a href={hilo(v.id)} {...externos}>
                      Leer hilo
                    </a>
                    {botonAfinidad(v)}
                  </div>
                </div>
              </article>
            ))}
          </div>
          {videos.length > limite && (
            <button
              className={styles.more}
              onClick={() => setLimite(limite + 9)}
            >
              Ver más videos
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
