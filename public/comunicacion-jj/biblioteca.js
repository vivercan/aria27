"use strict";
const list = document.querySelector("#skills");
const orderButtons = [...document.querySelectorAll("[data-order]")];
const e = value => String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const score = item => item.checks.length ? item.checks.filter(check=>check[1]).length/item.checks.length : -1;
const dateLabel = value => new Intl.DateTimeFormat("es-MX",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(value+"T12:00:00Z"));
let library = [], order = "utilidad", limit = 16, showAll = true;
const claves = s => s.replace(/\bcotiz\w*/g,"cotiz").replace(/\b(?:ventas?|vender)\b/g,"venta").replace(/\b(curso|agente|tarifa|folio|factura|reunion|presentacion)(?:es|s)?\b/g,"$1");
const norm = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function card(h, index) {
  const id=e(h.id), m=h.estudio || {}, checks=h.checks || [];
  const passes=checks.filter(c=>c[1]).length;
  const stars=h.votes==null?"Sin cifra individual":h.votes.toLocaleString("es-MX");
  const tests=checks.length?passes+" de "+checks.length:"Pendiente";
  const title=e(h.name), author=e(h.author);
  const poster=m.imagen ? '<img loading="'+(index<6?'eager':'lazy')+'" decoding="async" src="medios/'+e(m.imagen)+'" alt="" width="120" height="68">' : '<span class="skill-concept" data-visual="'+id+'" aria-hidden="true">'+window.TimonIllustration("skill:"+h.id,h.name+" · "+h.desc,h.author)+'</span>';
  const localVideos=(m.clips||[]).map(([slug,label])=>'<button data-clip="'+e(slug)+'" aria-pressed="false">'+e(label)+'</button>').join("");
  const extras=(m.tutoriales||[]).filter(v=>/^[\w-]{11}$/.test(v[0])).map(([key,label])=>'<button data-canal="'+e(key)+'" aria-pressed="false">'+e(label)+'</button>').join("");
  const img=localVideos||extras?'<button type="button" class="signal-mini skill-mini" data-preview aria-label="Reproducir video de '+title+'" aria-expanded="false">'+poster+'<span class="signal-mini-play" aria-hidden="true">▶</span></button>':poster;
  const films=localVideos||extras?'<details class="media-panel"><summary>Ver videos <span>('+((m.clips||[]).length+(m.tutoriales||[]).length)+')</span></summary><div class="video-options">'+localVideos+extras+'</div><div class="viewer"></div></details>':'';
  return `<article class="skill-card" id="${id}"><div class="skill-row"><div class="skill-identity">${img}<div><span class="byline">${author}</span><h3>${title}</h3><time class="skill-date" datetime="${e(h.date)}">${checks.length?"Prueba":"Incorporación"} · ${e(dateLabel(h.date))}</time></div></div><div class="skill-use"><p>${e(m.uso||h.desc)}</p></div><div class="metrics"><div><b>${e(stars)}</b><span>Estrellas en GitHub</span></div><div><b>${e(tests)}</b><span>Criterios cumplidos</span></div></div><a class="download" download href="descargas/${id}.zip" aria-label="Descargar ZIP de ${title}"><span aria-hidden="true">↓</span> Descargar ZIP</a></div><div class="skill-links"><details><summary>Uso y evidencia</summary><div class="detalle"><p>${e(h.desc)}</p><blockquote>${e(h.task)}</blockquote><p>${e(h.how)}</p><p><strong>${checks.length?"Prueba del":"Incorporación del"} ${e(dateLabel(h.date))}</strong><br>${e(m.alcance||h.scope)}</p><ul>${checks.map(([label,ok])=>'<li><b>'+(ok?'Cumplió':'No cumplió')+'</b> · '+e(label)+'</li>').join("")}</ul><p>Licencia: ${e(h.licencia||"Consulta el paquete")} ${h.fechaInstantanea?"· Versión verificada: "+e(dateLabel(h.fechaInstantanea)):""}</p><a href="${e(h.source)}" target="_blank" rel="noopener">Fuente de esta versión</a></div></details>${films}</div></article>`;
}
function render(){
  const byVotes=order==="votes";
  const terms=claves(norm(document.querySelector("#skill-buscar").value.trim())).split(/\s+/).filter(Boolean);
  const cat=document.querySelector("#skill-categoria").value;
  const rows=library.filter(row=>(!cat || row.categoria===cat) && terms.every(t=>claves(norm([row.name,row.author,row.desc,row.task,row.categoria].join(" "))).includes(t)));
  if(order==="votes" || order==="checks") rows.sort((a,b)=>(byVotes?(b.votes??-1)-(a.votes??-1):score(b)-score(a))||a.name.localeCompare(b.name,"es"));
  const visible=showAll?rows.length:Math.min(limit,rows.length);
  list.innerHTML=rows.slice(0,visible).map(card).join("") || "<p>Prueba con otra palabra o con todos los usos.</p>";
  document.querySelector("#skill-total").textContent=rows.length+" de "+library.length+" skills · "+visible+" visibles";
  document.querySelector("#skill-mas").hidden=rows.length<=visible;
  const allButton=document.querySelector("#skill-todos");
  allButton.hidden=!showAll&&rows.length<=16;
  allButton.setAttribute("aria-pressed",String(showAll));
  allButton.textContent=showAll?"Mostrar menos":"Ver toda la biblioteca";
  document.querySelector("#criterio").textContent=order==="utilidad"?"Selección por aplicación práctica en ventas, operación, datos, formación y desarrollo. Cada ZIP incluye su fuente y licencia.":byVotes?"Estrellas públicas de GitHub cuando el repositorio corresponde a un solo skill.":"Primero las habilidades con resultados medidos. Las demás aparecen como pendientes de prueba.";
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
document.querySelector("#skill-buscar").addEventListener("input",()=>{limit=16;render()});
document.querySelector("#skill-categoria").addEventListener("change",()=>{limit=16;render()});
document.querySelector("#skill-mas").addEventListener("click",()=>{limit+=32;render()});
document.querySelector("#skill-todos").addEventListener("click",()=>{showAll=!showAll;limit=16;render()});
async function init(){
  const response=await fetch("biblioteca.json",{cache:"no-cache"});
  if(!response.ok)throw Error();library=await response.json();
  const category=document.querySelector("#skill-categoria");
  [...new Set(library.map(r=>r.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es")).forEach(c=>category.add(new Option(c,c)));
  document.querySelector("#skill-buscar").value=new URLSearchParams(location.search).get("q")||"";
  const position=library.findIndex(r=>r.id===location.hash.slice(1));
  if(position>=limit)limit=position+1;
  render();
  if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
init().catch(()=>{list.textContent="No se pudo cargar la biblioteca. Actualiza la página para volver a intentarlo.";});
