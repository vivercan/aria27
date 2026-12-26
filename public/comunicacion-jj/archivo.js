"use strict";
const elem=id=>document.getElementById(id);
const claves = s => s.replace(/\bcotiz\w*/g,"cotiz").replace(/\b(?:ventas?|vender)\b/g,"venta").replace(/\b(curso|agente|tarifa|folio|factura|reunion|presentacion)(?:es|s)?\b/g,"$1");
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const fecha=(s,opts)=>new Intl.DateTimeFormat("es-MX",{timeZone:"UTC",...opts}).format(new Date(s+"T12:00:00Z"));
let archivo=[],limit=8,showAll=true, recursos={}, catalogo=[];
const safePath=s=>typeof s==="string"&&/^(?:fuentes|medios|demos-catalogo)\/[\w.-]+$/.test(s);
function media(x){const name=norm(x.nombre.split(" · ")[0]);const h=catalogo.find(h=>norm(h.nombre)===name);const m=h&&recursos[h.id];if(!m||!safePath(m.imagen))return "";const dest="herramientas.html#herr-"+encodeURIComponent(h.id);return `<figure class="archive-preview"><a href="${dest}" aria-label="Ficha actual de ${esc(h.nombre)}"><img loading="lazy" decoding="async" width="320" height="180" src="${esc(m.imagen)}" alt="${esc(h.nombre)}">${safePath(m.mp4)?'<span class="archive-play">▶ Ver ficha y video</span>':''}</a><figcaption class="archive-caption">Ficha actual · <a href="${esc(m.imagenFuente)}" target="_blank" rel="noopener">${esc(m.credito)}</a></figcaption></figure>`;}
function article(x){const m=media(x);return `<article${m?' class="archive-media"':''}>${m}<div><time datetime="${esc(x.fecha)}">${esc(fecha(x.fecha,{day:"numeric",month:"short",year:"numeric"}))} · ${esc(x.editor)}${x.version?" · "+esc(x.version):""}</time><h3>${esc(x.nombre)}</h3><p>${esc(x.uso)}</p><a href="${esc(x.url)}" target="_blank" rel="noopener">Fuente del lanzamiento</a></div></article>`;}
function render(){
  const terms=claves(norm(elem("consulta").value)).trim().split(/\s+/).filter(Boolean);
  const groups=archivo.map(w=>({...w,entradas:w.entradas.filter(x=>{
    const corpus=claves(norm([x.nombre,x.fecha,x.editor,x.uso,x.version||"",w.desde,w.hasta].join(" ")));
    return terms.every(t=>corpus.includes(t)) && x.fecha.startsWith(elem("mes").value) && (!elem("editor").value||x.editor===elem("editor").value);
  })})).filter(w=>w.entradas.length);
  const n=groups.reduce((sum,w)=>sum+w.entradas.length,0);
  elem("total").textContent=n+" novedades en "+groups.length+" semanas";
  elem("semanas").innerHTML=groups.slice(0,showAll?groups.length:limit).map(w=>'<section class="week"><h2>Semana del '+esc(fecha(w.desde,{day:"numeric",month:"short",year:"numeric"}))+' al '+esc(fecha(w.hasta,{day:"numeric",month:"short",year:"numeric"}))+'</h2>'+w.entradas.map(article).join("")+'</section>').join("")||"<p>Prueba con otra palabra o cambia los filtros.</p>";
  elem("mas").hidden=showAll||groups.length<=limit;
  const allButton=elem("archivo-todos");
  allButton.hidden=!showAll&&groups.length<=8;
  allButton.setAttribute("aria-pressed",String(showAll));
  allButton.textContent=showAll?"Mostrar menos":"Ver todas las semanas";
}
async function init(){
  const r=await fetch("historial.json",{cache:"no-cache"});if(!r.ok)throw Error();archivo=await r.json();
  const all=archivo.flatMap(x=>x.entradas), months=[...new Set(all.map(x=>x.fecha.slice(0,7)))].sort().reverse();
  months.forEach(m=>elem("mes").add(new Option(fecha(m+"-01",{month:"long",year:"numeric"}),m)));
  [...new Set(all.map(x=>x.editor))].sort((a,b)=>a.localeCompare(b,"es")).forEach(x=>elem("editor").add(new Option(x,x)));
  elem("consulta").value=new URLSearchParams(location.search).get("q")||"";render();
  const [c,m]=await Promise.allSettled([fetch("https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/catalogo.json",{cache:"no-cache"}).then(r=>r.json()),fetch("catalogo-medios.json",{cache:"no-cache"}).then(r=>r.json())]);if(c.status==="fulfilled"&&Array.isArray(c.value)&&m.status==="fulfilled"){catalogo=c.value.filter(h=>h&&typeof h.nombre==="string");recursos=m.value;render();}
}
["consulta","mes","editor"].forEach(id=>elem(id).addEventListener(id==="consulta"?"input":"change",()=>{limit=8;render();}));
elem("archivo-todos").addEventListener("click",()=>{showAll=!showAll;limit=8;render();});
elem("mas").addEventListener("click",()=>{limit+=8;render();});init().catch(()=>{elem("total").textContent="No se pudo cargar el archivo semanal.";});
