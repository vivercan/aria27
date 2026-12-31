"use strict";
const elem=id=>document.getElementById(id);
const claves = s => s.replace(/\bcotiz\w*/g,"cotiz").replace(/\b(?:ventas?|vender)\b/g,"venta").replace(/\b(curso|agente|tarifa|folio|factura|reunion|presentacion)(?:es|s)?\b/g,"$1");
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const fecha=(s,opts)=>new Intl.DateTimeFormat("es-MX",{timeZone:"UTC",...opts}).format(new Date(s+"T12:00:00Z"));
let archivo=[],limit=8,showAll=true, recursos={}, catalogo=[];
const safePath=s=>typeof s==="string"&&/^(?:fuentes|medios|demos-catalogo)\/[\w.-]+$/.test(s);
const portadas={
  "https://github.com/huggingface/huggingface_hub/releases/tag/v2.9.0": "fuentes/hub-xet-290.svg",
  "https://huggingface.co/blog/LingYu-Robotics/lingyu-real-world-robotics-dataset-v110-47-tasks": "fuentes/timon-unica-8976507e0f4463.webp",
  "https://discuss.huggingface.co/t/taskguard-verify-what-ai-coding-agents-actually-complete/195141": "fuentes/timon-unica-d49f5ee91d29f9.webp",
  "https://github.com/microsoft/Agensh/releases/tag/v1.6": "fuentes/timon-unica-40e0403e994ec5.webp",
  "https://github.com/zhayujie/CowAgent/releases/tag/2.3.2": "fuentes/timon-unica-97f9472cbeaf21.webp",
  "https://github.com/modelscope/ms-agent/releases/tag/v1.7.1": "fuentes/timon-unica-64c85585111691.webp",
  "https://github.com/huggingface/diffusers/releases/tag/v0.44.0": "fuentes/timon-unica-6d85a848c10064.webp",
  "https://github.com/MiniMax-AI/OpenAgentCore/releases/tag/v0.29.1": "fuentes/timon-unica-01f4325840d24d.webp",
  "https://github.com/NousResearch/hermes-agent/releases/tag/v1.1.2": "fuentes/timon-unica-a401bd739367ad.webp",
  "https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6": "medios/claude-56-proporcion.webp",
  "https://about.fb.com/news/2026/12/introducing-muse-image-2-muse-video-2-new-ai-features/": "medios/muse-editar-fotograma.webp",
  "https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1/": "medios/duplex-prueba-cita.webp",
  "https://pixverse.ai/en/blog/pixverse-unveils-v7": "medios/pixverse-v7-guion-por-segundos.webp",
  "https://blog.google/innovation-and-ai/models-and-research/google-labs/introducing-lyria-4/": "fuentes/timon-unica-befa3d5f9168d8.webp",
  "https://huggingface.co/blog/diffusersjs": "fuentes/timon-unica-d5029d2afb080f.webp",
  "https://sakana.ai/sakana-code-release/": "fuentes/timon-unica-5d3bb7acb1721c.webp",
  "https://claude.com/changelog/home-screen-widgets-from-claude": "medios/claude-widget-pedidos.webp"
};
function article(x){
  const id="archivo:"+x.nombre+":"+x.fecha+":"+(x.version||"");
  const visual=x.url==="https://github.com/crewAIInc/crewAI/releases/tag/1.15.37"?'<svg viewBox="0 0 640 284" width="640" height="284" xmlns="http://www.w3.org/2000/svg"><rect width="640" height="284" fill="#08254a"/><g font-family="Arial" font-weight="700" font-size="38"><rect x="25" y="38" width="590" height="190" rx="14" fill="white"/><path fill="#1648b7" d="M25 52Q25 38 39 38H601Q615 38 615 52V126H25Z"/><path stroke="#a3b7cf" stroke-width="3" d="M226 40V227M425 40V227"/><g text-anchor="middle" fill="white"><text x="125" y="96">Tarifa</text><text x="325" y="96">Moneda</text><text x="520" y="96">Unidad</text></g><g text-anchor="middle" fill="#0c2849"><text x="125" y="192">1,200</text><text x="325" y="192">MXN</text><text x="520" y="192">Viaje</text></g></g></svg>':portadas[x.url]?'<img loading="lazy" width="640" height="284" alt="" src="'+esc(portadas[x.url])+'">':window.TimonIllustration(id,x.nombre+" · "+x.uso,x.editor);
  const name=norm(x.nombre.split(" · ")[0]);
  const h=catalogo.find(h=>norm(h.nombre)===name),m=h&&recursos[h.id];
  const ficha=h?'<a class="archive-current" href="herramientas.html#herr-'+encodeURIComponent(h.id)+'">'+(m&&safePath(m.mp4)?"Ficha actual y video →":"Ficha actual →")+'</a>':"";
  return `<article class="archive-media"><span class="archive-concept" aria-hidden="true">${visual}</span><div><time datetime="${esc(x.fecha)}">${esc(fecha(x.fecha,{day:"numeric",month:"short",year:"numeric"}))} · ${esc(x.editor)}${x.version?" · "+esc(x.version):""}</time><h3>${esc(x.nombre)}</h3><details class="jj-use"><summary>¿Para qué sirve?</summary><p>${esc(x.uso)}</p></details><div class="jj-foot">${JJAccess.html(x.url,"",x.nombre)}<a href="${esc(x.url)}" target="_blank" rel="noopener">Fuente del lanzamiento ↗</a> ${ficha}</div></div></article>`;
}
function render(){
  const terms=claves(norm(elem("consulta").value)).trim().split(/\s+/).filter(Boolean);
  const groups=archivo.map(w=>({...w,entradas:w.entradas.filter(x=>{
    const corpus=claves(norm([x.nombre,x.fecha,x.editor,x.uso,x.version||"",w.desde,w.hasta].join(" ")));
    return terms.every(t=>corpus.includes(t)) && x.fecha.startsWith(elem("mes").value) && (!elem("editor").value||x.editor===elem("editor").value);
  })})).filter(w=>w.entradas.length);
  const n=groups.reduce((sum,w)=>sum+w.entradas.length,0);
  elem("total").textContent=n===0?"Sin resultados":n+(n===1?" novedad en ":" novedades en ")+groups.length+(groups.length===1?" semana":" semanas");
  elem("semanas").innerHTML=groups.slice(0,showAll?groups.length:limit).map(w=>'<section class="week"><h2>Semana del '+esc(fecha(w.desde,{day:"numeric",month:"short",year:"numeric"}))+' al '+esc(fecha(w.hasta,{day:"numeric",month:"short",year:"numeric"}))+'</h2>'+w.entradas.map(article).join("")+'</section>').join("")||"<p>Prueba con otra palabra o cambia los filtros.</p>";
  elem("mas").hidden=showAll||groups.length<=limit;
  const allButton=elem("archivo-todos");
  allButton.hidden=groups.length<=8;
  allButton.setAttribute("aria-pressed",String(showAll));
  allButton.textContent=showAll?"Ver solo 8 semanas":"Ver todas las semanas";
}
async function init(){
  const r=await fetch("historial.json",{cache:"no-cache"});if(!r.ok)throw Error();archivo=await r.json();
  const all=archivo.flatMap(x=>x.entradas), months=[...new Set(all.map(x=>x.fecha.slice(0,7)))].sort().reverse();
  months.forEach(m=>elem("mes").add(new Option(fecha(m+"-01",{month:"long",year:"numeric"}),m)));
  [...new Set(all.map(x=>x.editor))].sort((a,b)=>a.localeCompare(b,"es")).forEach(x=>elem("editor").add(new Option(x,x)));
  elem("consulta").value=new URLSearchParams(location.search).get("q")||"";render();
  const [c,m]=await Promise.allSettled([fetch("catalogo.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error();return r.json()}).catch(()=>fetch("https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/catalogo.json",{cache:"no-cache"}).then(r=>r.json())),fetch("catalogo-medios.json",{cache:"no-cache"}).then(r=>r.json())]);if(c.status==="fulfilled"&&Array.isArray(c.value)&&m.status==="fulfilled"){catalogo=c.value.filter(h=>h&&typeof h.nombre==="string");recursos=m.value;render();}
}
["consulta","mes","editor"].forEach(id=>elem(id).addEventListener(id==="consulta"?"input":"change",()=>{limit=8;render();}));
elem("archivo-todos").addEventListener("click",()=>{showAll=!showAll;limit=8;render();});
elem("mas").addEventListener("click",()=>{limit+=8;render();});init().catch(()=>{elem("total").textContent="No se pudo cargar el archivo semanal.";});

