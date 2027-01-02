"use strict";
const list = document.querySelector("#skills");
const orderButtons = [...document.querySelectorAll("[data-order]")];
const e = value => String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const score = item => item.checks.length ? item.checks.filter(check=>check[1]).length/item.checks.length : -1;
// Mérito sin posiciones reservadas. Dos semanas completas de la misma fuente.
function activity(row){
 const d=row.demand;
 if(!d||!/^https:\/\//.test(d.source)||d.unit!=="downloads"||d.days!==7||![d.current,d.previous].every(n=>Number.isSafeInteger(n)&&n>=0))return null;
 const age=Date.now()-Date.parse(d.end);
 if(!Number.isFinite(age)||age<0||age>8*86400000)return null;
 const delta=d.current-d.previous;
 return {count:d.current,delta,growth:delta>=10?delta/Math.max(20,d.previous):0,source:d.source,end:d.end};
}
function merit(row){
 const a=activity(row);
 const tests=score(row);
 const verified=tests>=0?55*tests*Math.min(1,row.checks.length/3):0;
 const docs=row.rating?row.rating:0;
 return verified+docs+(a?Math.min(20,5*Math.log10(1+a.count))+Math.min(15,10*a.growth):0);
}
const dateLabel = value => new Intl.DateTimeFormat("es-MX",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(value+"T12:00:00Z"));
let library = [], order = "utilidad", limit = 16, showAll = false;
const claves = s => s.replace(/\bcotiz\w*/g,"cotiz").replace(/\b(?:ventas?|vender)\b/g,"venta").replace(/\b(curso|agente|tarifa|folio|factura|reunion|presentacion)(?:es|s)?\b/g,"$1");
const norm = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function card(h, index) {
  const id=e(h.id), m=h.estudio || {}, checks=h.checks || [];
  const passes=checks.filter(c=>c[1]).length;
  const stars=h.votes==null?"Sin cifra individual":h.votes.toLocaleString("es-MX");
  const tests=checks.length?passes+" de "+checks.length:"Pendiente";
  const title=e(h.name), author=e(h.author);
  const cover=["skill-creator","constraint-driven-development","hallmark","frontend-slides","xlsx","extract-design-md"].includes(h.id);
  const poster=cover?'<img class="tf-art" src="medios/portada-'+id+'.webp" width="764" height="336" loading="'+(index<6?'eager':'lazy')+'" alt="">':id==="constraint-driven-development" ? '<picture><source media="(max-width: 960px)" srcset="medios/pruebas-mini.svg"><img src="medios/control-pruebas.svg" alt="Tarifas: una de dos pruebas ejecutadas antes de corregir y dos de dos después" width="720" height="320"></picture>' : m.imagen ? '<img loading="'+(index<6?'eager':'lazy')+'" decoding="async" src="medios/'+e(m.imagen)+'" alt="" width="120" height="68">' : '<span class="skill-concept" data-visual="'+id+'" aria-hidden="true">'+window.TimonIllustration("skill:"+h.id,h.name+" · "+h.desc,h.author)+'</span>';
  const localVideos=(m.clips||[]).map(([slug,label])=>'<button data-clip="'+e(slug)+'" aria-pressed="false">'+e(label)+'</button>').join("");
  const extras=(m.tutoriales||[]).filter(v=>/^[\w-]{11}$/.test(v[0])).map(([key,label])=>'<button data-canal="'+e(key)+'" aria-pressed="false">'+e(label)+'</button>').join("");
  const img=(localVideos||extras)&&!cover?'<button type="button" class="signal-mini skill-mini" data-preview aria-label="Reproducir video de '+title+'" aria-expanded="false">'+poster+'<span class="signal-mini-play" aria-hidden="true">▶ Ver video</span></button>':'<button type="button" class="jj-zoom" aria-label="Ampliar imagen de '+title+'">'+poster+'</button>';
  const films=localVideos||extras?'<details class="media-panel"><summary>Ver videos <span>('+((m.clips||[]).length+(m.tutoriales||[]).length)+')</span></summary><div class="video-options">'+localVideos+extras+'</div><div class="viewer"></div></details>':'';
  const url=h.external?h.download:"descargas/"+h.id+".zip";
  const official=h.id==="taste-skill"||h.id==="cnpj-skill-alta-proveedores";
  const action=official?JJAccess.html(h.source,h.id,h.name).replace('class="jj-get"','class="download jj-get"'):url?'<a class="download jj-get" download href="'+e(url)+'" aria-label="Descargar ZIP de '+title+'">↓ Descargar ZIP</a>':'<a class="download jj-get" aria-label="Fuente oficial · '+title+'" href="'+e(h.source)+'" target="_blank" rel="noopener">Fuente oficial</a>';
  const version=h.version||h.source.match(/\b[0-9a-f]{40}\b/i)?.[0]?.slice(0,10)||h.fechaInstantanea||"Sin versión declarada";
  const demand=activity(h);
  const signal=demand?'<p><a href="'+e(demand.source)+'" target="_blank" rel="noopener">'+demand.count+' descargas en 7 días · cambio '+(demand.delta>=0?'+':'')+demand.delta+' · corte '+e(demand.end)+'</a></p>':'';
  const sourceProof=id==="constraint-driven-development"?'<img loading="lazy" src="medios/control-pruebas.svg" alt="Antes se ejecutó una prueba de dos. Después se ejecutaron ambas.">':m.imagen&&cover?'<img loading="lazy" src="medios/'+e(m.imagen)+'" alt="Vista del ejemplo de '+title+'">':'';
  const evidence=sourceProof+signal+'<p><strong>'+e(h.platforms.join(" · "))+'</strong><br>Versión o revisión '+e(version)+'</p>'+(h.external?'<p>'+e(h.distribution)+'</p><p>Revisión documental · '+e(h.rating)+'/10. '+e(h.review)+'</p>':'');
  return `<article class="skill-card" id="${id}"><div class="skill-row"><div class="skill-identity">${img}<div><span class="byline">${author}</span><h3><a class="tf-skill-link" href="${location.pathname.startsWith("/comunicacion-jj")?"https://timonface.com":""}/skills/${id}">${JJAccess.badge?.(h.id,h.name,h.categoria)||""}${title}</a></h3><time class="skill-date" datetime="${e(h.date)}">${h.external?"Revisión de origen":checks.length?"Prueba":"Incorporación"} · ${e(dateLabel(h.date))}</time></div></div><div class="skill-use"><p>${e(m.uso||h.desc)}</p></div>${h.external?`<div class="doc-score">${e(h.license)} · Documentación ${e(h.rating)}/10${checks.length?` · ${passes}/${checks.length}&nbsp;controles`:""}</div>`:`<div class="metrics"><div><b>${e(stars)}</b><span>Estrellas en GitHub</span></div><div><b>${e(tests)}</b><span>Criterios cumplidos</span></div></div>`}<div class="tf-actions">${action}<button class="share-one" type="button" data-jj-share>Compartir skill</button></div></div><div class="skill-links"><p class="jj-skill-step">${official?"ZIP oficial · extrae la carpeta que contiene SKILL.md.":url?"Descarga, descomprime y revisa SKILL.md.":"Acceso oficial; no hay ZIP autorizado."}</p><details><summary>Cómo instalar · uso y evidencia</summary><div class="detalle">${evidence}${m.uso&&m.uso!==h.desc?`<p>${e(h.desc)}</p>`:""}<blockquote>${e(h.task)}</blockquote><p><strong>Cómo empezar:</strong> ${official?"Descarga el ZIP oficial completo y extrae la carpeta que contiene SKILL.md. Revisa SKILL.md y LICENSE; Timón Face no ha auditado todo el contenido. ":url?"Descarga el ZIP, descomprímelo y revisa SKILL.md y LICENSE. ":"Consulta la fuente oficial. "}${e(h.how)}</p><p><strong>${checks.length?"Prueba del":"Incorporación del"} ${e(dateLabel(id==="constraint-driven-development"?"2026-12-31":h.date))}</strong><br>${e(m.alcance||h.scope)}</p><ul>${checks.map(([label,ok])=>'<li><b>'+(ok?'Cumplió':'No cumplió')+'</b> · '+e(label)+'</li>').join("")}</ul><p>Licencia: ${e(h.licencia||"Consulta el paquete")} ${h.fechaInstantanea?"· Versión verificada: "+e(dateLabel(h.fechaInstantanea)):""}</p><a href="${e(h.source)}" target="_blank" rel="noopener">Fuente de esta versión</a></div></details>${films}</div></article>`;
}
function render(){
  const byVotes=order==="votes";
  const terms=claves(norm(document.querySelector("#skill-buscar").value.trim())).split(/\s+/).filter(Boolean);
  const cat=document.querySelector("#skill-categoria").value;
  const val=id=>document.getElementById(id).value;
  const rows=library.filter(row=>(!val("plataforma")||row.platforms.includes(val("plataforma")))&&(!val("desde")||row.date>=val("desde"))&&(!val("nota")||row.rating>=Number(val("nota")))&&(!val("solozip")||!row.external||row.download||row.id==="taste-skill")&&(!cat || row.categoria===cat) && terms.every(t=>claves(norm([row.name,row.author,row.desc,row.task,row.categoria,row.tags||"",row.platforms,row.purpose,row.license].join(" "))).includes(t)));
  if(order==="utilidad")rows.sort((a,b)=>merit(b)-merit(a)||b.date.localeCompare(a.date)||a.name.localeCompare(b.name,"es"));
  if(order==="fecha")rows.sort((a,b)=>b.date.localeCompare(a.date));
  if(order==="votes" || order==="checks") rows.sort((a,b)=>(byVotes?(b.votes??-1)-(a.votes??-1):score(b)-score(a))||a.name.localeCompare(b.name,"es"));

  const exact=rows.findIndex(row=>row.id===location.hash.slice(1)&&row.name===document.querySelector("#skill-buscar").value);
  if(exact>0)rows.unshift(...rows.splice(exact,1));
  const visible=showAll?rows.length:Math.min(limit,rows.length);
  list.innerHTML=rows.slice(0,visible).map(card).join("") || "<p>Prueba con otra palabra o con todos los usos.</p>";
  document.querySelector("#skill-total").textContent=rows.length+" de "+library.length+" skills · "+visible+(visible===1?" visible":" visibles");
  document.querySelector("#skill-mas").hidden=rows.length<=visible;
  const allButton=document.querySelector("#skill-todos");
  allButton.hidden=!showAll&&rows.length<=16;
  allButton.setAttribute("aria-pressed",String(showAll));
  allButton.textContent=showAll?"Mostrar menos":"Ver toda la biblioteca";
  document.querySelector("#criterio").textContent=order==="fecha"?"Orden por fecha de revisión o incorporación. La nota documental evalúa la evidencia disponible, no el rendimiento.":order==="utilidad"?"Primero los resultados comprobados. La nota documental se muestra por separado.":byVotes?"Estrellas públicas de GitHub cuando el repositorio corresponde a un solo skill.":"Primero las habilidades con resultados medidos. Las demás aparecen como pendientes de prueba.";
  orderButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.order===order)));
}
orderButtons.forEach(b=>b.addEventListener("click",()=>{order=b.dataset.order;limit=16;render();}));
function showFilm(button){
  const panel=button.closest(".media-panel");
  panel.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
  const viewer=panel.querySelector(".viewer"), title=button.textContent;
  const local=button.dataset.clip;
  if(local){
    const v=document.createElement("video");
    v.src="medios/"+local+".mp4";v.controls=true;v.playsInline=true;v.preload="metadata";v.setAttribute("aria-label",title);
    viewer.replaceChildren(v);v.play().catch(()=>{});
  } else {
    const key=button.dataset.canal, frame=document.createElement("iframe");
    frame.title=title;frame.src="https://www.youtube-nocookie.com/embed/"+key+"?hl=es&cc_lang_pref=es&autoplay=1";frame.referrerPolicy="strict-origin-when-cross-origin";frame.allow="autoplay; encrypted-media; fullscreen";frame.allowFullscreen=true;
    const link=document.createElement("a");link.href="https://www.youtube.com/watch?v="+key;link.target="_blank";link.rel="noopener";link.textContent="Abrir en YouTube";
    viewer.replaceChildren(frame,link);
  }
}
list.addEventListener("click",ev=>{
  const p=ev.target.closest("[data-preview]");if(p){const d=p.closest("article").querySelector(".media-panel");if(d)d.open=true;return;}
  const b=ev.target.closest("[data-clip],[data-canal]");if(b)showFilm(b);
});
list.addEventListener("toggle",ev=>{const d=ev.target;if(!d.matches(".media-panel"))return;const p=d.closest("article")?.querySelector("[data-preview]");if(p)p.setAttribute("aria-expanded",String(d.open));if(d.open){const b=d.querySelector("button");if(b)showFilm(b);}else{d.querySelector(".viewer").replaceChildren();}},true);
const searchBox=document.querySelector("#skill-buscar");
let searchEdited=searchBox.value!=="";
if(!searchEdited)searchBox.value=new URLSearchParams(location.search).get("q")||"";
searchBox.addEventListener("input",()=>{
  searchEdited=true;
  limit=16;
  if(library.length)render();
});
document.querySelector("#skill-categoria").addEventListener("change",()=>{limit=16;render()});
document.querySelector("#skill-mas").addEventListener("click",()=>{limit+=32;render()});
document.querySelector("#skill-todos").addEventListener("click",()=>{showAll=!showAll;limit=16;render()});
async function init(){
  const response=await fetch("biblioteca.json",{cache:"no-cache"});
  if(!response.ok)throw Error();const original=await response.json();
  // La colección adicional es opcional. Un error nunca debe bloquear la base.
  const seen=new Set(original.map(row=>row.id));
  const required=["id","name","author","purpose","date","version","example","requirements","license","source","category"];
  const payload=await fetch("diseno.json",{signal:globalThis.AbortSignal?.timeout?.(7000)}).then(r=>r.ok?r.json():[]).catch(()=>[]);
  const extra=Array.isArray(payload)?payload.filter(x=>{
    if(!x||!required.every(k=>typeof x[k]==="string"&&x[k].trim())||
      !/^[a-z0-9_-]+$/i.test(x.id)||seen.has(x.id)||!/^https:\/\//.test(x.source)||
      !Array.isArray(x.platforms)||!x.platforms.length||!x.platforms.every(p=>typeof p==="string")||
      (x.tags!=null&&(!Array.isArray(x.tags)||!x.tags.every(t=>typeof t==="string")))||!Number.isFinite(x.rating)||!Number.isFinite(Date.parse(x.date))||
      (x.download!=null&&!/^\/jj-skills\/[\w-]+\.zip$/.test(x.download))||
      (x.checks!=null&&(!Array.isArray(x.checks)||!x.checks.every(c=>Array.isArray(c)&&typeof c[0]==="string"&&typeof c[1]==="boolean"))))return false;
    seen.add(x.id);return true;
  }).map(({id,name,author,purpose,date,version,example,requirements,license,source,category,platforms,rating,download,checks,tags,review,distribution,commit,demand})=>({id,name,author,purpose,date,version,example,requirements,license,source,category,platforms,rating,download,checks,tags,review,distribution,commit,demand})):[];
  library=[...extra.map(x=>({...x,external:true,desc:x.purpose,task:x.example,how:x.requirements,categoria:x.category,licencia:x.license,scope:"Evaluación de la revisión indicada.",checks:x.checks||[]})),...original.map(x=>({...x,platforms:[/Claude/.test(x.how)?"Claude":"Agentes con SKILL.md"]}))];
  const select=document.getElementById("plataforma");
  [...new Set(library.flatMap(r=>r.platforms))].sort().forEach(v=>select.add(new Option(v,v)));
  for(const id of ["plataforma","desde","nota","solozip"])document.getElementById(id).onchange=()=>{limit=16;render()};
  document.getElementById("limpiar").onclick=()=>{history.replaceState(null,"",location.pathname);for(const el of document.querySelectorAll("#skill-buscar,.searchbar input,.searchbar select"))el.value="";limit=16;render()};
  document.querySelectorAll("[data-term]").forEach(b=>b.onclick=()=>{document.getElementById("limpiar").click();document.getElementById("skill-buscar").value=b.dataset.term;render()});
  const category=document.querySelector("#skill-categoria");
  [...new Set(library.map(r=>r.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es")).forEach(c=>category.add(new Option(c,c)));
  const fields=["skill-buscar","skill-categoria","plataforma","desde","nota","solozip"];
  const saved=history.state?.libraryView;
  window.addEventListener("pagehide",()=>{
    const values=fields.map(id=>document.getElementById(id).value);
    const opened=Array.from(list.querySelectorAll(".skill-links>details:first-of-type[open]"),el=>el.closest("article").id);
    history.replaceState({...history.state,libraryView:{values,opened,limit,order,showAll,y:scrollY}},"");
  });
  if(!searchEdited && saved && performance.getEntriesByType("navigation")[0]?.type==="back_forward"){
    fields.forEach((id,i)=>{document.getElementById(id).value=saved.values[i]});
    ({limit,order,showAll}=saved);
    render();
    for(const id of saved.opened){
      const detail=document.getElementById(id)?.querySelector(".skill-links>details");
      if(detail)detail.open=true;
    }
    // El primer cuadro puede conservar la altura del estado de carga.
    const stop=new AbortController();
    const cancel=()=>stop.abort();
    for(const event of ["pointerdown","wheel","touchstart","keydown","pagehide"])
      window.addEventListener(event,cancel,{once:true,passive:true,signal:stop.signal});
    await document.fonts.ready;
    const until=performance.now()+1800;
    function restoreScroll(){
      if(stop.signal.aborted)return;
      const maxY=document.scrollingElement.scrollHeight-innerHeight;
      if(maxY<saved.y && performance.now()<until){
        requestAnimationFrame(restoreScroll);
        return;
      }
      cancel();
      scrollTo({top:saved.y,behavior:"instant"});
    }
    requestAnimationFrame(restoreScroll);
    return;
  }
  const position=searchEdited ? -1 : library.findIndex(r=>r.id===location.hash.slice(1));
  if(position>=0){document.querySelector("#skill-buscar").value=library[position].name;showAll=true;}
  render();
  if(position>=0){
    const target=document.getElementById(library[position].id);
    await document.fonts.ready;
    requestAnimationFrame(()=>{
      if(target?.isConnected)target.scrollIntoView({block:"center",behavior:"instant"});
    });
  }
}
init().catch(()=>{list.textContent="No se pudo cargar la biblioteca. Actualiza la página para volver a intentarlo.";});
