"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, CircleAlert, Clock, Search, Users, Plus, RefreshCw } from "lucide-react";
import AuroraNatureVideo from "./AuroraNatureVideo";
import {dailyTip} from "@/lib/aurora/daily-tips";
import type { Resource } from "@/lib/aurora/schema";

const messages = [
  { topic: "RECURSOS HUMANOS", lines: ["Recursos, muchos.", "Humanos, primero."], detail: "Personas, jornadas y expedientes: el contexto para acompañar a tu equipo." },
  { topic: "TALENTO", lines: ["Que el puesto le quede.", "Y el talento le sobre."], detail: "Busca en tu cartera por perfil, experiencia y habilidades para la vacante." },
  { topic: "TIEMPO", lines: ["Que el tiempo cuente.", "Sin perder la cuenta."], detail: "Registra jornadas, revisa horas y conserva el motivo de cada corrección." },
  { topic: "EXPEDIENTES", lines: ["Dale su lugar a cada persona.", "Y a cada papel."], detail: "Reúne documentos y seguimiento en el expediente que les corresponde." },
  { topic: "CONTRATACIÓN", lines: ["Antes de dar el sí,", "reúne el porqué."], detail: "Organiza requisitos, entrevistas y estudios aportados por sus responsables." },
  { topic: "ACUERDOS", lines: ["Lo hablado hace camino.", "Lo escrito deja huella."], detail: "Documenta hechos, acuerdos y responsables para darles seguimiento." },
  { topic: "TU EQUIPO", lines: ["Pon atención a tu gente.", "Y fecha a cada pendiente."], detail: "Consulta personas y casos; registra las acciones y sus responsables." },
  { topic: "FUNDAMENTO", lines: ["Que la decisión tenga raíz.", "Y el talento, alas."], detail: "Consulta fuentes oficiales, su versión y su estado de revisión." },
  { topic: "JORNADAS", lines: ["Que la jornada cierre.", "Y las cuentas cuadren."], detail: "Revisa horarios y aclaraciones con su historial antes de calcular." },
  { topic: "SEGUIMIENTO", lines: ["Menos asuntos en el aire.", "Más acuerdos por escrito."], detail: "Da orden a las incidencias: qué ocurrió, quién atiende y qué sigue." },
  { topic: "RESPALDO", lines: ["Menos papeles sueltos.", "Más asuntos en regla."], detail: "Encuentra formatos y fundamentos; revisa su aplicación antes de firmar." },
  { topic: "DOCUMENTACIÓN", lines: ["Las palabras cuentan.", "Los documentos también."], detail: "Conserva el contexto y la evidencia de cada etapa de la relación laboral." },
];
const shortcuts = [
  { page: "candidates", label: "CONTRATACIÓN", lines: ["Buscar", "candidato"], detail: "Talento para echar raíces.", icon: Search, tone: "cobalt" },
  { page: "people", label: "MI EQUIPO", lines: ["Abrir", "expediente"], detail: "Cada trayectoria deja huella.", icon: Users, tone: "ice" },
  { page: "time_entries", label: "TIEMPO", lines: ["Registrar", "jornada"], detail: "Que cada hora cuente.", icon: Clock, tone: "mint" },
  { page: "cases", label: "SEGUIMIENTO", lines: ["Atender", "un caso"], detail: "Cada paso, con seguimiento.", icon: CircleAlert, tone: "sand" },
] as const;
type Destination = Resource | "documents" | "chat" | "updates";
type Props = { name: string; date: string; loading: boolean; totals: Record<"candidates" | "vacancies" | "people" | "cases", number>; onNavigate: (page: Destination) => void; onNewVacancy: () => void; onNewPerson: () => void; onNewTime: () => void; onNewCase: () => void; onReload: () => void; attention?: React.ReactNode; health?: React.ReactNode };

export default function AuroraHome({ name, date, loading, totals, onNavigate, onNewVacancy, onNewPerson, onNewTime, onNewCase, onReload, attention, health }: Props) {
  const [tip,setTip]=useState(()=>dailyTip());
  useEffect(()=>{const timer=setInterval(()=>setTip(dailyTip()),60000);return()=>clearInterval(timer);},[]);
  const [index, setIndex] = useState(0);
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
  useEffect(() => {
    if (reducedMotion || !visible) return;
    const timer = setInterval(() => setIndex(i => (i + 1) % messages.length), 24000);
    return () => clearInterval(timer);
  }, [reducedMotion, visible]);
  const message = messages[index];
  return <section className="aur-overview" aria-label="Resumen de Aurora">
    <div className="aur-overview-heading"><div><span className="aur-overview-dot" />Tu día, a primera vista.<span className="aur-overview-name"> Hola, {name}.</span></div><time>{date}</time></div>
    <div className="aur-overview-lead"><section className="aur-flight-hero aur-flight-hero--nature aur-flight-hero--hummingbird" aria-label="Ingenio con alas">
      <AuroraNatureVideo kind="hummingbird"/>
      <div className="aur-nature-shade" aria-hidden="true"/>
      <div className="aur-flight-copy">
        <div className="aur-flight-topic">{message.topic}<span />INGENIO CON ALAS</div>
        <h1>{message.lines[0]}<br />{message.lines[1]}</h1>
        <p>{message.detail}</p>
        <button className="aur-primary" onClick={() => onNavigate("candidates")}>Buscar candidatos<ArrowUpRight size={15} /></button>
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
    {attention}{health}
  </section>;
}
