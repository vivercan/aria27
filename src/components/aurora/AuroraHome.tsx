"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, CircleAlert, Clock, Search, Users, Pause, Play, Plus, RefreshCw } from "lucide-react";
import {dailyTip} from "@/lib/aurora/daily-tips";
import type { Resource } from "@/lib/aurora/schema";

const messages = [
  { topic: "TALENTO", lines: ["El talento toma vuelo.", "La decisión, fundamento."], detail: "Candidatos, estudios y seguimiento para decidir con contexto." },
  { topic: "CONTRATACIÓN", lines: ["Hay puestos que cubrir.", "Y talentos por descubrir."], detail: "Define la vacante. Encuentra el perfil en tu cartera." },
  { topic: "TIEMPO", lines: ["Que el tiempo cuente.", "Sin perder la cuenta."], detail: "Jornadas, horas y aclaraciones con su historial." },
  { topic: "RECURSOS HUMANOS", lines: ["Recursos, muchos.", "Humanos, primero."], detail: "Cada persona tiene una historia. Dale seguimiento." },
  { topic: "SEGURIDAD", lines: ["Menos cabos sueltos.", "Más pasos seguros."], detail: "Registra incidencias, responsables y acuerdos de seguimiento." },
  { topic: "EXPERIENCIA", lines: ["Que la experiencia pese.", "Sin cargar prejuicios."], detail: "Pon la atención en las competencias que necesita el puesto." },
  { topic: "EXPEDIENTES", lines: ["Cada firma abre una etapa.", "Cada expediente la cuenta."], detail: "Reúne documentos y conserva el contexto de cada persona." },
  { topic: "JORNADAS", lines: ["Las cuentas claras.", "Las jornadas también."], detail: "Consulta horarios y registra el motivo de cada corrección." },
  { topic: "EVALUACIONES", lines: ["Antes de dar el sí,", "reúne el porqué."], detail: "Autorización, fuente y resultado: cada estudio con respaldo." },
  { topic: "ACUERDOS", lines: ["Menos asuntos en el aire.", "Más acuerdos por escrito."], detail: "Hechos, responsables y próximos pasos en un mismo lugar." },
  { topic: "FUNDAMENTO", lines: ["Para tener la razón,", "hay que tener la fuente."], detail: "Consulta la biblioteca oficial y su fecha de actualización." },
  { topic: "TU EQUIPO", lines: ["Dale alas al talento.", "Y lugar a cada historia."], detail: "Del primer contacto al expediente: acompaña cada etapa." },
];
const shortcuts = [
  { page: "candidates", label: "CONTRATACIÓN", lines: ["Buscar", "candidato"], detail: "Que la experiencia cuente.", icon: Search, tone: "cobalt" },
  { page: "people", label: "MI EQUIPO", lines: ["Abrir", "expediente"], detail: "Cada persona, su historia.", icon: Users, tone: "ice" },
  { page: "time_entries", label: "TIEMPO", lines: ["Registrar", "jornada"], detail: "El tiempo sí cuenta.", icon: Clock, tone: "mint" },
  { page: "cases", label: "SEGUIMIENTO", lines: ["Atender", "un caso"], detail: "Menos cabos sueltos.", icon: CircleAlert, tone: "sand" },
] as const;
type Destination = Resource | "documents" | "chat" | "updates";
type Props = { name: string; date: string; loading: boolean; totals: Record<"candidates" | "vacancies" | "people" | "cases", number>; onNavigate: (page: Destination) => void; onNewVacancy: () => void; onNewPerson: () => void; onNewTime: () => void; onNewCase: () => void; onReload: () => void };

export default function AuroraHome({ name, date, loading, totals, onNavigate, onNewVacancy, onNewPerson, onNewTime, onNewCase, onReload }: Props) {
  const [tip,setTip]=useState(()=>dailyTip());
  useEffect(()=>{const timer=setInterval(()=>setTip(dailyTip()),60000);return()=>clearInterval(timer);},[]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => setReducedMotion(media.matches);
    const visibility = () => setVisible(!document.hidden);
    motion(); visibility();
    media.addEventListener("change", motion); document.addEventListener("visibilitychange", visibility);
    return () => { media.removeEventListener("change", motion); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  const running = !paused && !reducedMotion && visible;
  // The animation end, rather than a second timer, keeps the copy and flight in sync.
  const next = () => setIndex(i => (i + 1) % messages.length);
  const previous = () => { setPaused(true); setIndex(i => (i + messages.length - 1) % messages.length); };
  const advance = () => { setPaused(true); next(); };
  const message = messages[index];
  return <section className="aur-overview" aria-label="Resumen de Aurora">
    <div className="aur-overview-heading"><div><span className="aur-overview-dot" />Tu día, a primera vista.<span className="aur-overview-name"> Hola, {name}.</span></div><time>{date}</time></div>
    <div className="aur-overview-lead"><section className={"aur-flight-hero" + (running ? " is-running" : " is-paused") + (reducedMotion ? " is-reduced" : "")} aria-label="Ingenio con alas">
      <div className="aur-flight-copy" key={"copy-" + index}>
        <div className="aur-flight-topic">{message.topic}<span />INGENIO CON ALAS</div>
        <h1>{message.lines[0]}<br />{message.lines[1]}</h1>
        <p>{message.detail}</p>
        <button className="aur-primary" onClick={() => onNavigate("candidates")}>Buscar candidatos<ArrowUpRight size={15} /></button>
      </div>
      <div className="aur-flight-stage" aria-hidden="true">
        <div className="aur-flight-halo" />
        <div key={"flight-" + index} className="aur-bird-flight" onAnimationEnd={event => { if (event.target === event.currentTarget && event.animationName === "aur-arrive-hover-leave" && running) next(); }}>
          <div className="aur-bird-hover"><img src="/aurora-rh/colibri.png" alt="" width={240} height={207} draggable={false} /><img className="aur-wing-echo" src="/aurora-rh/colibri.png" alt="" width={240} height={207} draggable={false} /></div>
          <i className="aur-feather-light light-one" /><i className="aur-feather-light light-two" /><i className="aur-feather-light light-three" />
        </div>
      </div>
      <div className="aur-flight-controls">
        <button aria-label="Mensaje anterior" onClick={previous}><ChevronLeft size={15} /></button>
        <span aria-label={`Mensaje ${index + 1} de ${messages.length}`}>{String(index + 1).padStart(2, "0")} <span>/ {messages.length}</span></span>
        <button aria-label="Siguiente mensaje" onClick={advance}><ChevronRight size={15} /></button>
        {!reducedMotion && <button aria-label={paused ? "Reanudar animación" : "Pausar animación"} onClick={() => setPaused(p => !p)}>{paused ? <Play size={13} /> : <Pause size={13} />}</button>}
      </div>
    </section>
    <div className="aur-stats-shelf"><span className="aur-eyebrow">EN TU ESPACIO</span><div className="aur-overview-stats" aria-label="Indicadores">
      {([['candidates', 'Candidatos'], ['vacancies', 'Vacantes'], ['people', 'Personas'], ['cases', 'Casos']] as const).map(([resource, title]) => <button key={resource} onClick={() => onNavigate(resource)} aria-label={`${title}: ${loading ? "cargando" : totals[resource]}. Abrir ${title.toLowerCase()}`}><div><span>{title}</span><strong>{loading ? "—" : totals[resource]}</strong></div><ArrowUpRight size={18} /></button>)}
    </div>
    </div></div><div className="aur-overview-section"><div><span className="aur-eyebrow">A UN CLIC</span><h2>Tu trabajo. A tu ritmo.</h2></div><button className="aur-icon-btn" aria-label="Actualizar datos" disabled={loading} onClick={onReload}><RefreshCw size={15} /></button></div>
    <div className="aur-overview-shortcuts">
      {shortcuts.map((item,i) => <button key={item.page} className={"aur-album-card cover-"+i} aria-label={item.lines.join(" ")} onClick={() => item.page === "cases" ? onNewCase() : item.page === "time_entries" ? onNewTime() : onNavigate(item.page)}><span className={"aur-album-cover art-"+i}><span className="aur-album-tag">{item.label}</span><span className="aur-album-open"><item.icon size={21}/></span></span><strong>{item.lines.join(" ")}</strong><span className="aur-album-caption">{item.detail}</span></button>)}
    </div>
    <div className="aur-overview-actions"><button className="aur-home-tip" onClick={()=>onNavigate("updates")} title={tip.text}><small>CONSEJO DEL DÍA</small>{tip.title}<ArrowUpRight size={14}/></button><div><button className="aur-secondary" onClick={onNewVacancy}><Plus size={15} />Crear vacante</button><button className="aur-outline" onClick={onNewPerson}><Plus size={15} />Agregar persona</button></div></div>
  </section>;
}
