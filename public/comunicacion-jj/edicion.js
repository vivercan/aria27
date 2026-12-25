"use strict";
const byId = id => document.getElementById(id);
const remote = "https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/ediciones.json";
const niveles = {A:"Probar hoy",B:"Guardar",C:"Referencia",D:"Descartada"};
const norm = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const fmt = s => new Date(s+"T12:00:00Z").toLocaleDateString("es-MX",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
const el = (tag,text,cls) => { const node=document.createElement(tag); if(text!=null)node.textContent=text;if(cls)node.className=cls;return node; };
function link(text,href) {const a=el("a",text);a.href=href;return a;}
function safeUrl(value) {try{return new URL(value).protocol==="https:";}catch{return false;}}
function asset(path){return typeof path==="string" && /^(?:fuentes|descargas|demos-catalogo|medios)\/[\w.-]+$/.test(path);}
let editions=JSON.parse(byId("initial").textContent), media=JSON.parse(byId("media").textContent);
let archive=false,limit=20,library=[],weekly=[],news=[],searchLoaded=false,partial=false;
editions.sort((a,b)=>b.fecha.localeCompare(a.fecha));
const params=new URLSearchParams(location.search), requested=params.get("edicion");
let lastDay=editions.some(d=>d.fecha===requested)?requested:editions[0].fecha;
let date=requested==="todas"?"all":lastDay;
archive=date==="all"||params.get("vista")==="revisadas";
const initialLevel=params.get("nivel");
if(archive&&Object.hasOwn(niveles,initialLevel||""))byId("level").value=initialLevel;
function syncView(){
 const url=new URL(location.href);
 if(date==="all")url.searchParams.set("edicion","todas");else if(date!==editions[0].fecha)url.searchParams.set("edicion",date);else url.searchParams.delete("edicion");
 if(archive&&date!=="all")url.searchParams.set("vista","revisadas");else url.searchParams.delete("vista");
 if(archive&&byId("level").value)url.searchParams.set("nivel",byId("level").value);else url.searchParams.delete("nivel");
 history.replaceState(null,"",url);
}
function picked(rows){return rows.filter(i=>i.nivel==="A"&&[i.nombre,i.titulo,i.resuelve,i.prueba,i.limite,i.categoria,i.idioma,i.region].every(v=>typeof v==="string"&&v.trim())&&safeUrl(i.url)).slice(0,6);}
function options(){
 const day=byId("day");day.replaceChildren(new Option("Todas las ediciones","all"),...editions.map(d=>new Option(fmt(d.fecha),d.fecha)));day.value=date;
}
function openItem(item,day){
  const box=byId("story"),m=media[item.id]||{};box.replaceChildren(el("p",fmt(day)+" · "+item.categoria,"eyebrow"),el("h2",item.titulo),el("p",item.nombre+" · "+item.resuelve));
  const dl=el("dl");for(const [k,v] of [["Qué pasó en la prueba",item.prueba],["Cuándo descartarla",item.limite],["Idioma y región",item.idioma+" · "+item.region]]){dl.append(el("dt",k),el("dd",v));}box.append(dl);
  if(asset(m.mp4)){const v=el("video");v.controls=true;v.playsInline=true;v.preload="none";v.src=m.mp4;if(asset(m.imagen))v.poster=m.imagen;if(asset(m.subtitulos)){const t=el("track");t.kind="captions";t.srclang="es";t.label="Español";t.src=m.subtitulos;v.append(t);}box.append(el("p",m.titulo||"Demostración en español","eyebrow"),v);}
  if(asset(item.zip)){const a=link("Descargar ZIP",item.zip);a.download="";box.append(a);}
  if(safeUrl(item.url))box.append(link("Abrir fuente oficial",item.url));
  if(safeUrl(item.fuente))box.append(link(item.lanzamiento ? "Ver lanzamiento · "+item.lanzamiento : "Ver fuente complementaria",item.fuente));
  if(safeUrl(m.imagenFuente))box.append(link("Crédito de imagen",m.imagenFuente));
  if(/^[\w-]{11}$/.test(m.youtube||""))box.append(link(m.tituloTutorial || "Ver video complementario","https://www.youtube.com/watch?v="+m.youtube));
  byId("detail").showModal();
}
function row(item,day){
  const r=el("article",null,"row"),m=media[item.id],copy=el("div",null,"copy");
  let preview;
  if(asset(m?.imagen)){
    const img=el("img",null,"thumb");img.alt="";img.width=240;img.height=135;img.loading="lazy";img.decoding="async";img.src=m.imagen;
    if(asset(m.mp4)){
      preview=el("button",null,"signal-mini");preview.type="button";preview.setAttribute("aria-label","Reproducir video de "+item.nombre);preview.setAttribute("aria-expanded","false");
      const play=el("span","▶","signal-mini-play");play.setAttribute("aria-hidden","true");
      preview.append(img,play,el("span","Video en español","signal-mini-tag"));r.append(preview);
    }else r.append(img);
  }else{
    const fig=el("figure",null,"entry-editorial");
    const img=el("img",null,"thumb");img.alt="";img.width=680;img.height=380;img.loading="lazy";img.decoding="async";
    const category=norm(item.categoria+" "+item.nombre+" "+item.titulo);
    const key=/voz|audio|transcri/.test(category)?"voz":/video|audiovisual/.test(category)?"video":/diseno|imagen/.test(category)?"diseno":/modelo/.test(category)?"modelos":/desarrollo|codigo/.test(category)?"codigo":/automat|agente/.test(category)?"agentes":"productividad";
    img.src="medios/editorial-"+key+".webp";fig.append(img,el("figcaption","Ilustración editorial con IA · Comunicación JJ"));r.append(fig);
  }
  const btn=el("button",item.titulo,"title");btn.onclick=()=>openItem(item,day);
  const meta=el("div",null,"entry-meta");
  meta.append(el("span",item.nombre,"entry-name"));
  if(archive){
    const badge=el("span",item.nivel+" · "+(niveles[item.nivel]||"Sin nivel"),"entry-level");
    badge.dataset.level=item.nivel;meta.append(badge);
  }
  copy.append(btn,meta,el("p",item.breve||item.resuelve,"sub"));r.append(copy);
  if (asset(m?.mp4)) {
    const panel = el("details"), toggle = el("summary", "Ver video en español");
    const player = el("video");
    player.controls = true;
    player.playsInline = true;
    player.preload = "none";
    player.src = m.mp4;
    if (asset(m.imagen)) player.poster = m.imagen;
    if (asset(m.subtitulos)) {
      const captions = el("track");
      captions.kind = "captions";
      captions.srclang = "es";
      captions.label = "Español";
      captions.src = m.subtitulos;
      player.append(captions);
    }
    panel.append(toggle, player, el("p", m.titulo, "sub"));
    if (safeUrl(m.imagenFuente)) panel.append(link(m.credito || "Fuente de la imagen", m.imagenFuente));
    player.setAttribute("aria-label",m.titulo||("Video de "+item.nombre));
    panel.addEventListener("toggle", () => {if(preview)preview.setAttribute("aria-expanded",String(panel.open));if(!panel.open)player.pause();});
    if(preview)preview.addEventListener("click",()=>{panel.open=true;player.play().catch(()=>{});});
    copy.append(panel);
  }
  const actions=el("div",null,"row-actions");
  if(asset(item.zip)){const a=link("Descargar ZIP ↓",item.zip);a.className="actions";a.download="";actions.append(a);}
  const b=el("button","Ver ficha","tiny");b.setAttribute("aria-label","Ver ficha: "+item.nombre);b.onclick=btn.onclick;actions.append(b);
  if(safeUrl(item.url)){const source=link("Fuente oficial",item.url);source.className="source-link";actions.append(source);}
  r.append(actions);return r;
}
function render(){
 const allDays=date==="all", day=editions.find(d=>d.fecha===date);
 const groups=allDays?editions:(day?[day]:[editions[0]]);
 const all=groups.flatMap(d=>d.entradas), featured=groups.flatMap(d=>picked(d.entradas));
 const level=byId("level").value, showArchive=allDays||archive;
 document.querySelector("h1").textContent=allDays?"Todas las ediciones":archive?"Archivo de la edición":date===editions[0].fecha?"Qué probar hoy":"Qué probar ese día";
 byId("reviewed").textContent=all.length;byId("chosen").textContent=featured.length;
 byId("edition-count").textContent=allDays?groups.length+" ediciones":"";
 byId("edition-count").hidden=!allDays;
 const archiveButton=byId("archive");
 archiveButton.textContent=archive?"Volver a la portada":"Ver las "+all.length+" revisadas →";
 archiveButton.hidden=allDays;archiveButton.setAttribute("aria-pressed",String(!allDays&&archive));
 const allButton=byId("all-days");
 allButton.setAttribute("aria-pressed",String(allDays));
 allButton.textContent=allDays?"Volver a la edición":"Ver todo el listado";
 byId("filter").hidden=!showArchive;
 const root=byId("entries"), fragment=document.createDocumentFragment();
 root.classList.toggle("all-editions",allDays);
 let count=0;
 for(const group of groups){
   const rows=showArchive?group.entradas.filter(i=>!level||level===i.nivel):picked(group.entradas);
   if(!rows.length)continue;
   count+=rows.length;
   let target=fragment;
   if(allDays){
     const section=el("section",null,"edition-group");
     const heading=el("h2",fmt(group.fecha),"edition-heading");
     heading.id="edition-"+group.fecha;
     heading.append(el("span",rows.length+(rows.length===1?" revisión":" revisiones"),"edition-total"));
     section.setAttribute("aria-labelledby",heading.id);section.append(heading);fragment.append(section);target=section;
   }
   for(const item of rows)target.append(row(item,group.fecha));
 }
 if(!count)fragment.append(el("p",showArchive?"Sin entradas en este nivel. Selecciona Todos para volver al listado completo.":"Ninguna herramienta entró a la portada en esta edición.","empty-list"));
 root.replaceChildren(fragment);
 byId("visible-count").textContent=showArchive?count+" de "+all.length+" revisiones":"";
 byId("visible-count").hidden=!showArchive;
}
async function json(path){const r=await fetch(path,{cache:"no-cache",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();return r.json();}
function search(){
 const q=norm(byId("q").value.trim()), words=q.split(/\s+/);byId("results").hidden=!q;byId("daily").hidden=Boolean(q);if(!q)return;
 const entries=editions.flatMap(d=>d.entradas.map(i=>({title:i.nombre,body:[i.titulo,i.resuelve,i.categoria,i.nivel,i.limite,i.prueba,d.fecha].join(" "),label:"Edición · "+d.fecha,open:()=>openItem(i,d.fecha)})));
 const all=[...entries,...news,...library,...weekly,{title:"Crear un curso con IA",body:"Formación capacitación guion video evaluación",label:"Curso guiado",url:"curso.html"}];
 const hits=all.filter(i=>words.every(w=>norm(i.title+" "+i.body+" "+i.label).includes(w)));
 byId("match").textContent=hits.length+" coincidencias"+(!searchLoaded?" · cargando biblioteca e historial…":partial?" · índice parcial":"");
 byId("hits").replaceChildren(...hits.slice(0,limit).map(i=>{const node=el("article",null,"row"),copy=el("div",null,"copy"),t=i.open?el("button",i.title,"title"):link(i.title,i.url);if(i.open)t.onclick=i.open;copy.append(t,el("p",i.label,"sub"));node.append(copy);return node;}));byId("next").hidden=hits.length<=limit;
}
let indexes;
async function newsIndex() {
  const response = await fetch("noticias.html", {signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw Error("Noticias no disponibles");
  const html = new DOMParser().parseFromString(await response.text(), "text/html");
  return [...html.querySelectorAll("#titulares article[id]")].map(article => ({
    title: article.querySelector("h2").textContent, body: article.textContent,
    label: "Noticias mundiales", url: "noticias.html#" + encodeURIComponent(article.id)
  }));
}
function loadIndexes() {
 if (indexes) return indexes;
 indexes = Promise.allSettled([json("biblioteca.json"), json("historial.json"), newsIndex()]).then(([b,h,n]) => {
   if (b.status === "fulfilled") library = b.value.map(i => ({title:i.name, body:[i.desc,i.task,i.categoria].join(" "), label:"Skill descargable", url:"skills.html#"+encodeURIComponent(i.id)}));
   if (h.status === "fulfilled") weekly = h.value.flatMap(w => w.entradas.map(i => ({title:i.nombre, body:i.uso+" "+i.editor, label:"Archivo semanal · "+i.fecha, url:"archivo.html?q="+encodeURIComponent(i.nombre)})));
   if (n.status === "fulfilled") news = n.value;
   partial = [b,h,n].some(result => result.status === "rejected");
   searchLoaded = true;
   search();
 });
 return indexes;
}
byId("q").oninput=()=>{limit=20;search();if(byId("q").value)loadIndexes();};byId("next").onclick=()=>{limit+=20;search();};
function setDate(value){
 if(date!=="all")lastDay=date;
 if(value==="all"){date="all";archive=true;}else{date=value;lastDay=value;archive=false;}
 byId("day").value=date;byId("level").value="";render();syncView();
}
byId("day").onchange=e=>setDate(e.target.value);
byId("all-days").onclick=()=>setDate(date==="all"?(editions.some(d=>d.fecha===lastDay)?lastDay:editions[0].fecha):"all");
byId("archive").onclick=()=>{archive=!archive;byId("level").value="";render();syncView();};
byId("level").onchange=()=>{render();syncView();};
byId("close").onclick=()=>byId("detail").close();byId("detail").onclose=()=>byId("story").replaceChildren();
document.addEventListener("keydown",e=>{if(e.key==="/"&&!["INPUT","SELECT","TEXTAREA"].includes(e.target.tagName)&&!byId("detail").open){e.preventDefault();byId("q").focus();}});
options();render();
json(remote).then(days=>{if(!Array.isArray(days)||!days.length||!days.every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)&&Array.isArray(d.entradas)))throw Error();days.sort((a,b)=>b.fecha.localeCompare(a.fecha));if(days[0].fecha<editions[0].fecha)return;const newest=date===editions[0].fecha;editions=days;if(date!=="all"&&(newest||!editions.some(d=>d.fecha===date)))date=editions[0].fecha;if(!editions.some(d=>d.fecha===lastDay))lastDay=editions[0].fecha;options();render();search();}).catch(()=>{byId("notice").textContent=date==="all"?"Mostrando el historial guardado.":"Mostrando la edición guardada del "+fmt(date)+".";});
json("catalogo-medios.json").then(m=>{media=m;render();}).catch(()=>{});
