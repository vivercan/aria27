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
let date=requested==="todas"?"all":editions.some(d=>d.fecha===requested)?requested:"current";
let feedResolved=false;
let pendingDate=/^\d{4}-\d{2}-\d{2}$/.test(requested||"")&&!editions.some(d=>d.fecha===requested)?requested:null;
archive=date==="all"||params.get("vista")!=="recomendadas";
const initialLevel=params.get("nivel");
if(archive&&Object.hasOwn(niveles,initialLevel||""))byId("level").value=initialLevel;
function syncView(){
 const url=new URL(location.href);
 if(pendingDate)url.searchParams.set("edicion",pendingDate);else if(date==="all")url.searchParams.set("edicion","todas");else if(date==="current")url.searchParams.delete("edicion");else url.searchParams.set("edicion",date);
 if(date!=="all")url.searchParams.set("vista",archive?"revisadas":"recomendadas");else url.searchParams.delete("vista");
 if(archive&&byId("level").value)url.searchParams.set("nivel",byId("level").value);else url.searchParams.delete("nivel");
 history.replaceState(null,"",url);
}
function picked(rows){return rows.filter(i=>i.nivel==="A"&&[i.nombre,i.titulo,i.resuelve,i.prueba,i.limite,i.categoria,i.idioma,i.region].every(v=>typeof v==="string"&&v.trim())&&safeUrl(i.url)).slice(0,6);}
// La portada muestra la revisión vigente por ID; el historial conserva las fechas.
function latestGroups(days){const seen=new Set();return [...days].sort((a,b)=>b.fecha.localeCompare(a.fecha)).map(d=>({...d,entradas:d.entradas.filter(i=>{if(seen.has(i.id))return false;seen.add(i.id);return true;})})).filter(d=>d.entradas.length);}
function mergeDays(saved,remote){const dates=new Map();for(const day of [...remote,...saved]){const previous=dates.get(day.fecha);const items=new Map((previous?.entradas||[]).map(i=>[i.id,i]));for(const item of day.entradas)items.set(item.id,item);dates.set(day.fecha,{...previous,...day,entradas:[...items.values()]});}return [...dates.values()].sort((a,b)=>b.fecha.localeCompare(a.fecha));}
function restoreView(){const url=new URL(location.href);const requested=url.searchParams.get("edicion");date=requested==="todas"?"all":editions.some(d=>d.fecha===requested)?requested:"current";pendingDate=!feedResolved&&/^\d{4}-\d{2}-\d{2}$/.test(requested||"")&&!editions.some(d=>d.fecha===requested)?requested:null;if(date!=="all"&&date!=="current")lastDay=date;archive=date==="all"||url.searchParams.get("vista")!=="recomendadas";const level=url.searchParams.get("nivel")||"";byId("level").value=archive&&Object.hasOwn(niveles,level)?level:"";options();render();}
function options(){
 const day=byId("day");day.replaceChildren(new Option("Últimas revisiones","current"),new Option("Historial completo · todas las revisiones","all"),...editions.map(d=>new Option(fmt(d.fecha),d.fecha)));day.value=date;
}
function openItem(item,day){
  const box=byId("story"),m=media[item.id]||{};box.replaceChildren(el("p",fmt(day)+" · "+item.categoria,"eyebrow"),el("h2",item.titulo),el("p",item.nombre+" · "+item.resuelve));
  const dl=el("dl");for(const [k,v] of [["Qué pasó en la prueba",item.prueba],["Cuándo descartarla",item.limite],["Idioma y región",item.idioma+" · "+item.region]]){dl.append(el("dt",k),el("dd",v));}box.append(dl);
  if(asset(m.mp4)){const v=el("video");v.controls=true;v.playsInline=true;v.preload="none";v.src=m.mp4;if(asset(m.imagen))v.poster=m.imagen;if(asset(m.subtitulos)){const t=el("track");t.kind="captions";t.srclang="es";t.label="Español";t.src=m.subtitulos;v.append(t);}box.append(el("p",m.titulo||"Demostración en español","eyebrow"),v);}
  if(asset(item.zip)){const a=link("Descargar ZIP",item.zip);a.download="";box.append(a);}
  if(safeUrl(item.url)&&!asset(item.zip))JJAccess.place(box,item.url,item.id,item.nombre);
  if(safeUrl(item.fuente))box.append(link(item.lanzamiento ? "Ver lanzamiento · "+item.lanzamiento : "Ver fuente complementaria",item.fuente));
  if(safeUrl(m.imagenFuente))box.append(link("Crédito de imagen",m.imagenFuente));
  if(/^[\w-]{11}$/.test(m.youtube||""))box.append(link(m.tituloTutorial || "Ver video complementario","https://www.youtube.com/watch?v="+m.youtube));
  byId("detail").showModal();
}
const practical={
 browsewright:"Repite búsquedas de inventario en un portal autorizado sin entrar manualmente cada vez. La versión 0.12.0 permite supervisar el navegador; requiere instalación.",
 orso:"Cambia una página web y revisa el borrador antes de publicarlo. Útil si trabajas en Mac y tu sitio está en GitHub.",
 fitcheck:"Antes de descargar un modelo de IA, revisa si cabe en la memoria de tu tarjeta gráfica. La versión web básica es gratuita; el cálculo es orientativo.",
 "miser-dlp":"Filtra consultas que podrían exponer contraseñas o datos sensibles antes de enviarlas a un modelo. Requiere configurar y probar reglas de seguridad.",
 skybench:"Compara agentes que rellenan formularios antes de elegir uno. La evaluación reúne 81 ejecuciones; no demuestra desempeño en tu empresa.",
 "mimamsa-sft-v1":"Datos para entrenar modelos en idiomas de India. No es una aplicación lista para usar ni acredita español."
};
function row(item,day){
 const r=el("article",null,"row"),m=day<="2026-12-27"?(media[item.id]||{}):{},copy=el("div",null,"copy"),target=SignalReader.href("revision",item.id,day);
 r.append(SignalReader.visual(item.id,item.titulo,item.categoria,asset(m.mp4)?m.mp4:false,target,m.imagenFuente?m.imagen:null,m.credito,item.nombre));
 const title=link(item.titulo,target);title.className="title";
 const meta=el("div",null,"entry-meta"), badge=el("span",item.nivel+" · "+(niveles[item.nivel]||""),"entry-level");badge.dataset.level=item.nivel;meta.append(el("span",item.nombre+" · "+item.categoria,"entry-name"),badge);
 copy.append(title,meta,el("p",(day==="2026-12-27"?practical[item.id]:null)||item.resuelve||item.breve,"sub"));
 const actions=el("div",null,"row-actions"),more=link("Cómo usarlo →",target);more.className="reader-more";actions.append(more);
 JJAccess.place(actions,item.url,item.id,item.nombre,item.zip);
 copy.append(actions);r.append(copy);
 const side=el("details",null,"reader-side");side.append(el("summary","Qué cambió, prueba y límites"),el("p",item.breve||""),el("p",item.prueba||"Sin probar"),el("p",item.limite||""));r.append(side);return r;
}
function render(){
 const allDays=date==="all", current=date==="current", grouped=allDays||current, day=editions.find(d=>d.fecha===date);
 const groups=current?latestGroups(editions):allDays?editions:(day?[day]:[editions[0]]);
 const all=groups.flatMap(d=>d.entradas), featured=groups.flatMap(d=>picked(d.entradas));
 const level=byId("level").value, showArchive=allDays||archive;
 document.querySelector("h1").textContent=current?"Herramientas para probar hoy":allDays?"Historial completo de revisiones":date===editions[0].fecha?"Herramientas de IA de la última edición":"Herramientas de IA de esta edición";
 byId("reviewed").textContent=all.length;byId("reviewed-label").textContent=current?"herramientas":"revisiones";byId("chosen").textContent=featured.length;
 byId("edition-count").textContent=current?" · "+editions.reduce((n,d)=>n+d.entradas.length,0)+" revisiones en el historial":allDays?groups.length+" ediciones":"";
 byId("edition-count").hidden=!grouped;
 const archiveButton=byId("archive");
 archiveButton.textContent=archive?"Solo recomendadas":"Ver las "+all.length+" revisadas →";
 archiveButton.hidden=allDays;archiveButton.setAttribute("aria-pressed",String(!allDays&&archive));
 const allButton=byId("all-days");
 allButton.setAttribute("aria-pressed",String(allDays));
 allButton.textContent=allDays?"Volver a las últimas revisiones":"Ver historial completo";
 byId("filter").hidden=!showArchive;
 const root=byId("entries"), fragment=document.createDocumentFragment();
 root.classList.toggle("all-editions",grouped);
 let count=0;
 for(const group of groups){
   const rows=showArchive?group.entradas.filter(i=>!level||level===i.nivel):picked(group.entradas);
   if(!rows.length)continue;
   count+=rows.length;
   let target=fragment;
   if(grouped){
     const section=el("section",null,"edition-group");
     const heading=el("h2",fmt(group.fecha),"edition-heading");
     heading.id="edition-"+group.fecha;
     heading.append(el("span",rows.length+(current?(rows.length===1?" herramienta":" herramientas"):(rows.length===1?" revisión":" revisiones")),"edition-total"));
     section.setAttribute("aria-labelledby",heading.id);section.append(heading);fragment.append(section);target=section;
   }
   for(const item of rows)target.append(row(item,group.fecha));
 }
 if(!count)fragment.append(el("p",showArchive?"Sin entradas en este nivel. Selecciona Todos para volver al listado completo.":"Ninguna herramienta entró a la portada en esta edición.","empty-list"));
 root.replaceChildren(fragment);
 byId("visible-count").textContent=showArchive?count+" de "+all.length+(current?" herramientas":" revisiones"):"";
 byId("visible-count").hidden=!showArchive||count===all.length;
}
async function json(path){const r=await fetch(path,{cache:"no-cache",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();return r.json();}
function search(){
 const q=norm(byId("q").value.trim()), words=q.split(/\s+/);byId("results").hidden=!q;byId("signal-desk").hidden=Boolean(q);if(!q)return;
 const entries=editions.flatMap(d=>d.entradas.map(i=>({title:i.nombre,body:[i.titulo,i.resuelve,i.categoria,i.nivel,i.limite,i.prueba,d.fecha].join(" "),access:[i.url,i.id,i.nombre,i.zip],label:"Edición · "+d.fecha,url:SignalReader.href("revision",i.id,d.fecha)})));
 const all=[...entries,...news,...library,...weekly,{title:"Crear un curso con IA",body:"Formación capacitación guion video evaluación",label:"Curso guiado",url:"curso.html"}];
 const hits=all.filter(i=>words.every(w=>norm(i.title+" "+i.body+" "+i.label).includes(w)));

 byId("match").textContent=hits.length+" coincidencias"+(!searchLoaded?" · cargando biblioteca e historial…":partial?" · índice parcial":"");
 byId("hits").replaceChildren(...hits.map(i=>{const node=el("article",null,"row"),copy=el("div",null,"copy"),t=i.open?el("button",i.title,"title"):link(i.title,i.url);if(i.open)t.onclick=i.open;copy.append(t,el("p",i.label,"sub"));if(i.access){const action=JJAccess.button(...i.access);if(action)copy.append(action)}node.append(copy);return node;}));byId("next").hidden=true;
}
let indexes;
async function newsIndex() {
  const response = await fetch("noticias.html", {signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw Error("Noticias no disponibles");
  const html = new DOMParser().parseFromString(await response.text(), "text/html");
  return [...html.querySelectorAll("#titulares article[id]")].map(article => ({
    title: article.querySelector("h2").textContent, body: article.textContent,
    access:[article.querySelector(".news-source")?.href,article.id,article.querySelector("h2").textContent],label: "Noticias mundiales", url: SignalReader.href("noticia",article.id)
  }));
}
function loadIndexes() {
 if (indexes) return indexes;
 indexes = Promise.allSettled([Promise.all([json("biblioteca.json"),json("diseno.json").catch(()=>[])]).then(([old,added])=>[...(Array.isArray(added)?added:[]).filter(x=>x&&x.id&&x.name&&Array.isArray(x.platforms)).map(x=>({...x,desc:x.purpose,task:x.example,categoria:[x.category,...(Array.isArray(x.tags)?x.tags:[]),...x.platforms].join(" ")})),...old]), json("historial.json"), newsIndex()]).then(([b,h,n]) => {
   if (b.status === "fulfilled") library = b.value.map(i => ({access:[i.source,i.id,i.name,i.download===undefined?"descargas/"+i.id+".zip":i.download],title:i.name, body:[i.desc,i.task,i.categoria].join(" "), label:i.download===null?"Skill · fuente oficial":"Skill descargable", url:"skills.html#"+encodeURIComponent(i.id)}));
   if (h.status === "fulfilled") weekly = h.value.flatMap(w => w.entradas.map(i => ({access:[i.url,"",i.nombre],title:i.nombre, body:i.uso+" "+i.editor, label:"Archivo semanal · "+i.fecha, url:"archivo.html?q="+encodeURIComponent(i.nombre)})));
   if (n.status === "fulfilled") news = n.value;
   partial = [b,h,n].some(result => result.status === "rejected");
   searchLoaded = true;
   search();
 });
 return indexes;
}
byId("q").oninput=()=>{limit=20;search();if(byId("q").value)loadIndexes();};byId("next").onclick=()=>{limit+=20;search();};
function setDate(value){
 // Una elección manual gana a la fecha solicitada inicialmente.
 pendingDate=null;byId("notice").textContent="";
 if(date!=="all"&&date!=="current")lastDay=date;
 if(value==="all"||value==="current"){date=value;archive=true;}else{date=value;lastDay=value;archive=true;}
 byId("day").value=date;byId("level").value="";render();syncView();
}
byId("day").onchange=e=>setDate(e.target.value);
byId("all-days").onclick=()=>setDate(date==="all"?"current":"all");
byId("archive").onclick=()=>{archive=!archive;byId("level").value="";render();syncView();};
byId("level").onchange=()=>{render();syncView();};
byId("close").onclick=()=>byId("detail").close();byId("detail").onclose=()=>byId("story").replaceChildren();
document.addEventListener("keydown",e=>{if(e.key==="/"&&!["INPUT","SELECT","TEXTAREA"].includes(e.target.tagName)&&!byId("detail").open){e.preventDefault();byId("q").focus();}});
// Navegación editorial: fuentes existentes, sin cifras fijas.
const jumps=document.querySelector(".reader-jumps");
if (jumps) {
 const sections = [
   ["Herramientas de IA", "edicion", "daily"],
   ["Noticias de IA", "noticias", "desk-news"],
   ["Catálogo", "catalogo", "desk-tools"]
 ];
 const pages = [["Descargar skills", "skills.html"], ["Aprender", "curso.html"], ["Archivo", "archivo.html"]];
 const sectionLinks = sections.map(([label, key, panel]) => {
   const item = link(label, location.href);
   item.dataset.section = key;
   item.setAttribute("aria-controls", panel);
   return item;
 });
 jumps.replaceChildren(...sectionLinks, ...pages.map(([label, path]) => link(label, path)));

 function sectionUrl(key) {
   const url = new URL(location.href);
   url.hash = "";
   url.searchParams.set("seccion", key);
   return url;
 }

 function showSection() {
   const url = new URL(location.href);
   const legacy = sections.find(([, , panel]) => "#" + panel === url.hash);
   const selected = legacy || sections.find(([, key]) => key === url.searchParams.get("seccion")) || sections[0];
   if (legacy) history.replaceState(history.state, "", sectionUrl(selected[1]));
   sections.forEach(([, key, panel], index) => {
     const active = key === selected[1];
     byId(panel).hidden = !active;
     sectionLinks[index].href = sectionUrl(key);
     if (active) sectionLinks[index].setAttribute("aria-current", "location");
     else sectionLinks[index].removeAttribute("aria-current");
   });
 }
 jumps.addEventListener("click", event => {
   const item = event.target.closest("a[data-section]");
   if (!item || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
   event.preventDefault();
   if (!item.hasAttribute("aria-current")) history.pushState(null, "", sectionUrl(item.dataset.section));
   byId("q").value = "";
   search();
   showSection();
 });
 window.addEventListener("popstate",()=>{restoreView();showSection();});
 window.addEventListener("hashchange", showSection);
 showSection();
}
const brand=document.querySelector(".signal-name small");if(brand){brand.textContent="Lo nuevo en IA, explicado en español.";brand.lang="es";}
options();render();
if(pendingDate)byId("notice").textContent="Buscando la edición solicitada del "+fmt(pendingDate)+"…";
json(remote).then(days=>{if(!Array.isArray(days)||!days.length||!days.every(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)&&Array.isArray(d.entradas)&&d.entradas.every(i=>i&&typeof i.id==="string"&&i.id.trim())&&new Set(d.entradas.map(i=>i.id)).size===d.entradas.length))throw Error();editions=mergeDays(editions,days);feedResolved=true;if(pendingDate){const target=pendingDate;pendingDate=null;if(editions.some(d=>d.fecha===target)){date=target;lastDay=target;byId("notice").textContent="";}else{byId("notice").textContent="No se encontró la edición solicitada del "+fmt(target)+". Mostramos las revisiones vigentes.";}syncView();}if(date!=="all"&&date!=="current"&&!editions.some(d=>d.fecha===date))date="current";if(!editions.some(d=>d.fecha===lastDay))lastDay=editions[0].fecha;options();render();search();}).catch(()=>{feedResolved=true;if(pendingDate){const target=pendingDate;pendingDate=null;byId("notice").textContent="No fue posible consultar la edición solicitada del "+fmt(target)+". Mostramos las revisiones guardadas.";return;}byId("notice").textContent=date==="all"?"Mostrando el historial guardado.":date==="current"?"Mostrando las revisiones guardadas.":"Mostrando la edición guardada del "+fmt(date)+".";});
json("catalogo-medios.json").then(m=>{media=m;render();}).catch(()=>{});

