"use strict";
(() => {
  const input=document.getElementById("busca-global"), out=document.getElementById("global-resultados");
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const claves = s => s.replace(/\bcotiz\w*/g,"cotiz").replace(/\b(?:ventas?|vender)\b/g,"venta").replace(/\b(curso|agente|tarifa|folio|factura|reunion|presentacion)(?:es|s)?\b/g,"$1");
const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  let loading=null, sequence=0;
  const sources=[
    ["biblioteca.json",rows=>rows.map(i=>({titulo:i.name,kind:"Skill · "+(i.categoria||i.author),uso:i.estudio?.uso||i.desc,terms:i.task||"",url:"skills.html#"+encodeURIComponent(i.id),zip:"descargas/"+encodeURIComponent(i.id)+".zip"}))],
    ["historial.json",weeks=>weeks.flatMap(w=>w.entradas.map(i=>({titulo:i.nombre,kind:"Archivo · "+i.fecha,uso:i.uso,terms:i.editor,url:"archivo.html?q="+encodeURIComponent(i.nombre)})))],
    ["https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/catalogo.json",rows=>rows.map(i=>({titulo:i.nombre,kind:"Herramienta · "+i.editor,uso:i.funcion,terms:i.prueba,url:i.url}))]
  ];
  async function index(){
    const results=await Promise.allSettled(sources.map(async([url,map])=>{const r=await fetch(url,{signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error();return map(await r.json());}));
    const items=results.filter(r=>r.status==="fulfilled").flatMap(r=>r.value);
    items.push({titulo:"Diseña un curso comercial con IA",kind:"Curso guiado · 5 módulos",uso:"Convierte tu experiencia en guion, video, actividad y evaluación.",terms:"capacitación Moodle H5P Canva HeyGen Rise NotebookLM",url:"curso.html"});
    return {items,incompleto:results.some(r=>r.status==="rejected")};
  }
  async function search(){
    const n=++sequence,q=input.value.trim();if(!q){out.replaceChildren();return;}
    loading ||= index();const {items,incompleto}=await loading;if(n!==sequence)return;
    const words=claves(norm(q)).split(/\s+/);const rows=items.map(i=>{const title=claves(norm(i.titulo)), all=claves(norm([i.titulo,i.kind,i.uso,i.terms].join(" ")));return {i,rank:words.every(w=>all.includes(w))?1+words.filter(w=>title.includes(w)).length:0};}).filter(r=>r.rank).sort((a,b)=>b.rank-a.rank);
    out.innerHTML='<p>'+rows.length+(rows.length===1?' coincidencia':' coincidencias')+(rows.length>15?' · mostrando las primeras 15':'')+(incompleto?' · una fuente no respondió':'')+'</p>'+rows.slice(0,15).map(({i})=>'<div class="resultado"><div><small>'+esc(i.kind)+'</small><a href="'+esc(i.url)+'">'+esc(i.titulo)+'</a><span>'+esc(i.uso)+'</span></div>'+(i.zip?'<a class="link-key" href="'+esc(i.zip)+'" download>Descargar ZIP</a>':'')+'</div>').join("");
  }
  document.getElementById("consulta-global").addEventListener("submit",event=>{event.preventDefault();search();});
  input.addEventListener("input",search);
})();
