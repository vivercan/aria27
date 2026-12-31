"use strict";
(()=>{
 const base="https://aria.jjcrm27.com/comunicacion-jj",dialog=document.querySelector("#jj-share");
 const get=id=>document.getElementById(id);
 function canonical(){
  const current=new URL(location.href),out=new URL(base+current.pathname.slice('/comunicacion-jj'.length).replace(/^\/(index.html)?$/,''));
  for(const key of ["seccion","edicion","vista","nivel","tipo","id","fecha","leer"]){
   const value=current.searchParams.get(key);
   if(value&&/^[a-zA-Z0-9_-]+$/.test(value))out.searchParams.set(key,value);
  }
  if(/^#(?:herr-|modulo-|daily$|desk-|[a-z0-9-]+$)/.test(current.hash)&&document.getElementById(current.hash.slice(1)))out.hash=current.hash;
  return out;
 }
 function show(url,title){
  const link=String(url),text=title+" · Timón Face JJ27";
  get("jj-address").value=link;
  get("jj-whatsapp").href="https://wa.me/?text="+encodeURIComponent(text+"\n"+link);
  get("jj-result").textContent="";
  get("jj-native").hidden=typeof navigator.share!=="function";
  get("jj-native").onclick=async()=>{try{await navigator.share({title:text,url:link})}catch(err){if(err.name!=="AbortError")get("jj-result").textContent="Elige WhatsApp o copia el enlace."}};
  get("jj-copy").onclick=async()=>{try{await navigator.clipboard.writeText(link);get("jj-result").textContent="Enlace copiado."}catch{get("jj-address").focus();get("jj-address").select();get("jj-result").textContent="Selecciona Copiar en tu dispositivo."}};
  dialog.showModal();
 }
 get("jj-close").onclick=()=>dialog.close();
 document.addEventListener("click",ev=>{
  const btn=ev.target.closest("[data-jj-share]");if(!btn)return;
  const article=btn.closest(".skill-card"),url=canonical();
  if(article){url.hash=article.id;url.search="";}
  if(btn.dataset.readId){url.search="";url.searchParams.set("leer",btn.dataset.readId)}
  show(url,article?.querySelector("h3")?.textContent||btn.dataset.readTitle||document.querySelector("#detail-content h1")?.textContent||document.title.split("|")[0].trim())
 });
})();
// Agrupar los controles en pantallas estrechas sin perder su estado.
(()=>{
 const small=matchMedia("(max-width: 840px)");
 const wraps=[];
 function fold(label,nodes){
  nodes=nodes.filter(Boolean);if(!nodes.length)return;
  const box=document.createElement("details"),sum=document.createElement("summary");
  box.className="jj-fold";sum.textContent=label;box.append(sum);nodes[0].before(box);box.append(...nodes);wraps.push(box);
 }
 const $=s=>document.querySelector(s);
 if($("#skills")){
  const row=$(".searchbar"),search=$("#skill-buscar").parentElement;
  $(".toolbar").before(search);search.classList.add("solo-search");
  fold("Ordenar y filtrar",[$(".toolbar"),row,$(".quick")]);
  wraps[0].classList.add("jj-tools");
  fold("Ver demostración en video",[$("#avance")]);
 }
 if($("#daily"))fold("Historial, recomendaciones y nivel",[$(".ledger"),$("#filter")]);
 if($("#intereses"))fold("Elegir mis temas",[$("#intereses")]);
 if($("#temario"))fold("Programa y avance",[$(".programa")]);
 if($("#lista"))fold("Filtrar por categoría",[$("#filtros")]);
 if($("#feed"))fold("Filtrar por tema",[$("#filters")]);
 if($("#semanas"))fold("Mes y editor",[$("#mes")?.parentElement,$("#editor")?.parentElement]);
 const sync=()=>{for(const box of wraps)box.open=!small.matches&&!box.classList.contains("jj-tools")};
 sync();small.addEventListener("change",sync);
 if(!$("#signal-desk")){const nav=$("header nav");if(nav)nav.before($("#jj-actions"))}
})();
if(document.querySelector("#skills")){
 const dialog=document.createElement("dialog");
 dialog.id="jj-picture";
 dialog.innerHTML='<form method="dialog"><strong></strong><button>Cerrar ×</button></form><div></div><p></p>';
 document.body.append(dialog);
 document.addEventListener("click",event=>{
  const btn=event.target.closest(".jj-zoom");if(!btn)return;
  const row=btn.closest("article");
  dialog.querySelector("strong").textContent=row.querySelector("h3").textContent;
  dialog.querySelector("div").replaceChildren(btn.firstElementChild.cloneNode(true));
  dialog.querySelector("p").textContent=row.querySelector(".skill-use").textContent;
  dialog.showModal();
 });
}
/* Icons from https://github.com/lobehub/lobe-icons
MIT License

Copyright (c) 2023 LobeHub

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
;(()=>{
 const bar=document.getElementById("jj-actions");
 if(!bar||document.getElementById("jj-guide"))return;
 const items=[
 [
  "chatgpt",
  "ChatGPT",
  "Analizar una tabla",
  "Ventas por periodo",
  "Compara dos periodos de ventas. Pide el cálculo y verifica el total en tu hoja original.",
  "En este CSV, ¿qué tres clientes variaron más? Separa precio y volumen. Muestra la fórmula.",
  "report-builder",
  "Diseño de reportes",
  "https://help.openai.com/es-419/articles/8437071-data-analysis-with-chatgpt",
  "Analizar datos en ChatGPT"
 ],
 [
  "gemini",
  "Gemini",
  "Investigar un mercado",
  "Investiga un mercado",
  "Revisa el plan y abre las fuentes antes de citar cifras en una reunión.",
  "Compara tres transportistas. ¿Quién publica cobertura y tarifas?",
  "account-research",
  "Investigación de cuentas",
  "https://support.google.com/gemini/answer/15719111?hl=es-ES",
  "Investigar con Deep Research"
 ],
 [
  "claude",
  "Claude",
  "Mantener un proyecto",
  "Propuestas en equipo",
  "Reúne tus plantillas en un proyecto. Retira las condiciones vencidas.",
  "Usa la plantilla vigente. Deja en blanco las tarifas sin confirmar.",
  "status-report",
  "Informe de estatus",
  "https://support.claude.com/es/articles/9519177-como-puedo-crear-y-gestionar-proyectos",
  "Crear y gestionar proyectos"
 ],
 [
  "deepseek",
  "DeepSeek",
  "Conectar una aplicación",
  "Prueba una API",
  "Valida el formato con datos ficticios. La API puede generar cargos.",
  "Extrae destino y hora de «viernes en Querétaro». Marca lo que falte.",
  "skill-creator",
  "Skill Creator",
  "https://api-docs.deepseek.com/",
  "Primera petición a la API · inglés"
 ],
 [
  "perplexity",
  "Perplexity",
  "Encontrar fuentes",
  "Verifica una cifra",
  "Rastrea el dato hasta su fuente. Comprueba la fecha y la unidad.",
  "Busca la última cifra de exportaciones de México. Enlaza la tabla de INEGI.",
  "search-strategy",
  "Estrategia de búsqueda de evidencia",
  "https://www.perplexity.ai/es-MX/hub/blog/getting-started-with-perplexity",
  "Primeros pasos en Perplexity"
 ],
 [
  "copilot",
  "Microsoft 365 Copilot",
  "Preparar una reunión",
  "Acuerdos de reunión",
  "Resume notas en Microsoft 365. El acceso depende de tu licencia y permisos.",
  "Separa acuerdos, fechas y responsables. Indica lo pendiente.",
  "call-summary",
  "Resumen de llamada",
  "https://support.microsoft.com/es-es/microsoft-365-copilot/copilot-tutorial-start-using-copilot",
  "Empezar con Microsoft 365 Copilot"
 ],
 [
  "notebooklm",
  "Gemini Notebook",
  "Consultar documentos",
  "Compara manuales",
  "Antes NotebookLM. Contrasta las citas con la versión vigente del manual.",
  "¿Qué cambió en las entregas? Cita el apartado de cada manual.",
  "research-summarizer",
  "Resumen de investigación",
  "https://support.google.com/gemininotebook/answer/16206563?hl=es",
  "Crear un cuaderno con fuentes"
 ],
 [
  "huggingface",
  "Hugging Face",
  "Aprender sobre agentes",
  "Aprende a usar agentes",
  "El curso enseña a evaluar agentes. Para practicar conviene saber Python.",
  "¿Cómo probarías un agente de inventario si el producto no existe?",
  "agent-designer",
  "Diseño de agentes",
  "https://huggingface.co/learn/agents-course/es/unit0/introduction",
  "Curso de agentes en español"
 ],
 [
  "mistral",
  "Mistral Vibe",
  "Editar un documento",
  "De archivo a borrador",
  "Adjunta un documento y trabaja el borrador en Canvas. Revisa que conserve las cifras.",
  "Convierte estas notas en una propuesta. Marca los importes que requieren confirmación.",
  "copy-editing",
  "Edición de textos comerciales",
  "https://docs.mistral.ai/vibe/work/web/files-and-canvas",
  "Usar archivos y Canvas · inglés"
 ],
 [
  "firefly",
  "Adobe Firefly",
  "Crear imágenes",
  "Una portada para tu idea",
  "Describe la escena y deja libre el área del titular. Revisa detalles antes de publicar.",
  "Fotografía de una libreta azul frente a un muelle de carga al amanecer. Deja aire arriba.",
  "cinematic-shot-prompting",
  "Diseño de tomas",
  "https://helpx.adobe.com/es/firefly/web/work-with-images/generate-images/generate-images-from-text-descriptions.html",
  "Crear imágenes desde texto"
 ]
];
 const icon=id=>'<img width="26" height="26" alt="" src="/comunicacion-jj/guia-ia/'+id+'.svg">';
 const open=document.createElement("button");
 open.id="jj-discover";open.type="button";open.setAttribute("aria-haspopup","dialog");
 open.innerHTML='<span>'+items.slice(0,3).map(row=>icon(row[0])).join("")+'</span>Guía de IA';
 bar.append(open);
 const box=document.createElement("dialog");
 box.id="jj-guide";box.setAttribute("aria-labelledby","jj-question");
 box.innerHTML='<form method="dialog"><strong id="jj-question">¿Qué IA te conviene?</strong><button autofocus>Cerrar ×</button></form><button type="button" id="jj-picker" aria-expanded="false" aria-controls="jj-ais"></button><div class="jj-options" id="jj-ais">'+items.map(([id,name,task])=>'<button type="button">'+icon(id)+'<span>'+name.replace('Microsoft 365 Copilot','Copilot 365')+'<small>'+({chatgpt:"Analizar datos",gemini:"Investigar",claude:"Proyectos",deepseek:"Usar la API",perplexity:"Ver fuentes",copilot:"Reuniones",notebooklm:"Leer archivos",huggingface:"Crear agentes",mistral:"Editar archivos",firefly:"Crear imágenes"}[id]||task)+'</small></span></button>').join("")+'</div><div class="jj-review" aria-live="polite"></div>';
 document.body.append(box);
 const choices=Array.from(box.querySelectorAll(".jj-options button")),review=box.querySelector(".jj-review");
 if(/^\/comunicacion-jj\/?$/.test(location.pathname)){
  const listing=document.createElement("script");
  listing.type="application/ld+json";
  listing.textContent=JSON.stringify({"@context":"https://schema.org","@type":"ItemList",name:"Guía de IA de Timón Face",itemListOrder:"https://schema.org/ItemListUnordered",itemListElement:items.map(([id,name,,heading,description],i)=>({"@type":"ListItem",position:i+1,item:{"@type":"WebApplication",name,description:heading+". "+description,url:"https://aria.jjcrm27.com/comunicacion-jj?guia="+id}}))});
  document.head.append(listing);
 }
 const rates={
 "chatgpt": {
  "id": "chatgpt",
  "free": true,
  "price": "Gratis · Plus 20 USD/mes",
  "url": "https://chatgpt.com/pricing/",
  "limit": "El plan gratis limita las cargas de archivos.",
  "benefit": "Compara tablas y explica los cálculos.",
  "alternative": "Claude para redactar el informe."
 },
 "gemini": {
  "id": "gemini",
  "free": true,
  "price": "Gratis · AI Plus 4.99 USD/mes en EE. UU.",
  "url": "https://gemini.google/subscriptions/",
  "limit": "La capacidad de investigación depende del plan.",
  "benefit": "Arma un informe de mercado a partir de una pregunta.",
  "alternative": "Perplexity para rastrear un dato puntual."
 },
 "claude": {
  "id": "claude",
  "free": true,
  "price": "Gratis · Pro 20 USD/mes",
  "url": "https://claude.com/pricing",
  "limit": "Hay cuotas por semana y por periodos de cinco horas.",
  "benefit": "Conserva el estilo de tus propuestas en un proyecto.",
  "alternative": "Gemini Notebook para contrastar documentos."
 },
 "deepseek": {
  "id": "deepseek",
  "free": false,
  "price": "API Flash 0.15–0.30 USD por millón de tokens de entrada sin caché",
  "url": "https://api-docs.deepseek.com/quick_start/pricing",
  "limit": "La salida se cobra aparte y el precio varía por horario.",
  "benefit": "Convierte texto en datos estructurados para tu aplicación.",
  "alternative": "Hugging Face para explorar otros modelos."
 },
 "perplexity": {
  "id": "perplexity",
  "free": true,
  "price": "Gratis · Pro 17 USD/mes con pago anual",
  "url": "https://www.perplexity.ai/es-MX/hub/pricing",
  "limit": "El plan gratis limita el uso diario y los modelos.",
  "benefit": "Encuentra la fuente que respalda una cifra.",
  "alternative": "Gemini para una investigación amplia."
 },
 "copilot": {
  "id": "copilot",
  "free": false,
  "price": "Empresa Estándar con Copilot 28.20 USD/usuario al mes",
  "url": "https://www.microsoft.com/es-mx/microsoft-365/business/microsoft-365-business-standard-with-copilot",
  "limit": "Requiere licencia y acceso a los archivos del equipo.",
  "benefit": "Resume acuerdos dentro de Microsoft 365.",
  "alternative": "Claude si ya tienes las notas."
 },
 "notebooklm": {
  "id": "notebooklm",
  "free": true,
  "price": "Gratis con cuenta de Gmail",
  "url": "https://support.google.com/gemininotebook/answer/16213268?hl=es",
  "limit": "Hasta 50 fuentes por cuaderno, sin contar las notas.",
  "benefit": "Compara manuales y localiza el pasaje citado.",
  "alternative": "Claude para redactar una versión nueva."
 },
 "huggingface": {
  "id": "huggingface",
  "free": true,
  "price": "Gratis · PRO 9 USD/mes",
  "url": "https://huggingface.co/pricing",
  "limit": "El cómputo gratuito tiene cuotas y puede haber fila.",
  "benefit": "Explora modelos y aprende a construir agentes.",
  "alternative": "DeepSeek para integrar una API."
 },
 "mistral": {
  "id": "mistral",
  "free": true,
  "price": "Gratis · Pro 14.99 USD/mes antes de impuestos",
  "url": "https://mistral.ai/pricing",
  "limit": "El plan gratis limita búsquedas y sesiones de código.",
  "benefit": "Trabaja con un archivo y edita el resultado en Canvas.",
  "alternative": "Claude para trabajar con archivos y código."
 },
 "firefly": {
  "id": "firefly",
  "free": true,
  "price": "Gratis · Standard 199 MXN/mes sin IVA",
  "url": "https://www.adobe.com/mx/products/firefly/plans.html",
  "limit": "El acceso gratuito a los modelos es limitado.",
  "benefit": "Genera imágenes a partir de una descripción.",
  "alternative": "ChatGPT para bocetar conceptos visuales."
 }
};
 const tasks={
  todas:["Todas las tareas",items.map(r=>r[0])],
  datos:["Analizar tablas",["chatgpt","mistral"]],
  fuentes:["Investigar con fuentes",["perplexity","gemini"]],
  redactar:["Redactar y revisar",["claude","mistral","chatgpt"]],
  archivos:["Consultar documentos",["notebooklm","mistral","claude"]],
  equipo:["Preparar una reunión",["copilot","claude"]],
  desarrollo:["Agentes y API",["huggingface","deepseek"]],
  imagen:["Crear una imagen",["firefly","chatgpt"]]
 };
 const toolbar=document.createElement('div');
 toolbar.className="jj-modes";
 toolbar.innerHTML='<button type="button">Reseñas</button><button type="button">Comparar</button><button type="button">Ranking</button>';
 const mast=document.createElement('div');mast.className='jj-top';
 box.prepend(mast);mast.append(box.querySelector('form'),toolbar);
 const extra=document.createElement('div');
 extra.className="jj-extra";box.append(extra);
 const modes=[...toolbar.querySelectorAll('button')];
 let mode=0;
 const filters=document.createElement("div");
 filters.className="jj-filters";
 filters.innerHTML='<label>¿Qué quieres hacer?<select id="jj-task">'+Object.entries(tasks).map(([id,[title]])=>'<option value="'+id+'">'+title+'</option>').join("")+'</select></label><label>Presupuesto<select id="jj-money"><option value="all">Todos</option><option value="free">Plan gratis</option><option value="paid">Solo pago</option></select></label><label>Experiencia<select id="jj-level"><option value="all">Todos</option><option value="start">Sin programar</option><option value="dev">Desarrollo</option></select></label>';
 const [task,money,level]=filters.querySelectorAll("select");
 const results=document.createElement("div");
 function compare(){
  const ids=tasks[task.value][1].filter(id=>{
   const dev=["deepseek","huggingface"].includes(id);
   return (money.value==="all"||rates[id].free===(money.value==="free"))&&(level.value==="all"||dev===(level.value==="dev"));
  });
  results.innerHTML='<div class="jj-status"><strong role="status">'+(ids.length?ids.length+' '+(ids.length===1?'opción':'opciones'):'Sin coincidencias')+'</strong><button type="button" class="jj-reset">Quitar filtros</button></div><small>'+(ids.length?'31 dic 2026 · Precios según región.':'Cambia la tarea, el presupuesto o la experiencia.')+'</small><div class="jj-match">'+ids.map(id=>{
   const i=items.findIndex(row=>row[0]===id),r=rates[id];
   let benefit=r.benefit;
   if(task.value==="imagen"&&id==="chatgpt")benefit="Boceta la escena y ajusta la imagen mediante instrucciones.";
   if(task.value==="equipo"&&id==="claude")benefit="Prepara una minuta a partir de notas que tú aportes.";
   if(task.value==="archivos"&&id==="claude")benefit="Contrasta los archivos que guardaste en tu proyecto.";
   if(task.value==="redactar"&&id==="chatgpt")benefit="Transforma tus notas en un informe y ajusta el tono.";
   if(task.value==="datos"&&id==="mistral")benefit="Consulta un CSV y prepara un informe en Canvas.";
   return '<section><h3>'+icon(id)+items[i][1]+'</h3><a target="_blank" rel="noopener noreferrer" href="'+r.url+'">'+r.price+' ↗</a><p>'+benefit+'</p><p><strong>Límite</strong> · '+r.limit+'</p><button type="button" data-review="'+i+'">Reseña y tutorial →</button></section>';
  }).join("")+'</div>';
  box.scrollTop=0;
  results.querySelector(".jj-reset").onclick=()=>{for(const el of filters.querySelectorAll("select"))el.selectedIndex=0;compare();task.focus()};
  results.querySelectorAll("[data-review]").forEach(b=>b.onclick=()=>{read(Number(b.dataset.review));switchMode(0);modes[0].focus()});
 }
 filters.onchange=compare;
 box.addEventListener("focusin",event=>{
  const target=event.target;
  if(!box.open||mast.contains(target))return;
  if(target.classList.contains("jj-reset")||filters.contains(target)){box.scrollTop=0;return}
  if(target.getBoundingClientRect().top<mast.getBoundingClientRect().bottom)
   target.scrollIntoView({block:"center",behavior:"instant"});
 });
 function ranking(){
  extra.innerHTML='<h2>Visitas por categoría</h2><p>Mundo · Noviembre de 2026. Puestos por visitas, no por calidad.</p><div class="jj-match">'+[
   ["Chatbots e IA","ai-chatbots-and-tools",["chatgpt.com","gemini.google.com","claude.ai","chat.deepseek.com","openai.com"]],
   ["Diseño y multimedia","computers-electronics-and-technology/graphics-multimedia-and-web-design",["canva.com",null,"lovable.app","capcut.com","remove.bg"]]
  ].map(([title,path,list])=>'<section><h3>'+title+'</h3>'+list.map((domain,i)=>domain?'<p class="jj-rank"><strong>'+(i+1)+'</strong> '+domain+'</p>':'<p class="jj-rank"><strong>2</strong> Fuera de la selección</p>').join("")+'<a target="_blank" rel="noopener noreferrer" href="https://www.similarweb.com/top-websites/'+path+'/">Ver en Similarweb ↗</a></section>').join("")+'</div><p>Sin cambios de puesto frente a octubre · Consulta del 31 dic 2026.</p><h2>¿Quién gana visitas?</h2><p>Semrush · Visitas estimadas de noviembre frente a octubre de 2026. Cada barra parte de cero.</p><div class="jj-growth">'+[["huggingface.co",8.45],["claude.ai",6.89],["mistral.ai",4.08],["deepseek.com",-3.53],["chatgpt.com",-6.21],["gemini.google.com",-6.23],["perplexity.ai",-7.5]].map(([domain,change])=>'<a href="https://www.semrush.com/website/'+domain+'/overview/" target="_blank" rel="noopener noreferrer">'+domain+'<span class="jj-meter" aria-hidden="true"><i style="width:'+Math.abs(change)*5+'%;'+(change<0?'right:50%;background:#7046a8':'left:50%')+'"></i></span><b>'+(change>0?"+":"")+change+' %</b></a>').join("")+'</div>';
 }
 function switchMode(next){
  mode=next;box.dataset.mode=String(next);
  modes.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===next)));
  extra.replaceChildren();
  if(next===1){extra.append(filters,results);compare()}
  if(next===2)ranking();
  box.scrollTop=0;
 }
 modes.forEach((b,i)=>b.onclick=()=>switchMode(i));
 switchMode(0);

 let selected=0;
 const picker=box.querySelector("#jj-picker");
 picker.onclick=()=>{
  const expand=picker.getAttribute("aria-expanded")!=="true";
  picker.setAttribute("aria-expanded",String(expand));box.scrollTop=0;
 };
 function read(i){
  selected=i;
  picker.setAttribute("aria-expanded","false");
  picker.innerHTML=icon(items[i][0])+"<span>"+items[i][1].replace("Microsoft 365 Copilot","Copilot 365")+"<small>"+items[i][2]+"</small></span><em>Cambiar ▾</em>";
  if(box.open&&picker.offsetWidth){picker.focus({preventScroll:true});box.scrollTop=0}
  const [,name,,heading,copy,example,id,skill,url,tutorial]=items[i];
  choices.forEach((b,n)=>b.setAttribute("aria-pressed",String(i===n)));
  const traffic=i<4?"N.º "+(i+1)+" mundial por visitas":"Sin posición indicada";
  review.innerHTML='<small>'+name+' · JJ27 · 31 dic 2026</small><h2>'+heading+'</h2><p>'+copy+'</p><details class="jj-example" open><summary>Ejemplo para probar</summary><blockquote>'+example+'</blockquote></details><strong>Aprende más</strong><div class="jj-links"><a href="'+url+'" target="_blank" rel="noopener noreferrer">'+tutorial+' ↗</a><a href="skills.html?q='+encodeURIComponent(skill)+'#'+id+'">Skill · '+skill+'</a><a href="curso.html">Curso JJ27</a><a href="skills.html">Todos los skills</a></div><small>'+traffic+' · <a href="https://www.similarweb.com/top-websites/ai-chatbots-and-tools/" target="_blank" rel="noopener noreferrer">Similarweb ↗</a> · Chatbots y herramientas de IA · nov 2026. Tráfico web consultado el 31 dic 2026.</small>';
  const product=items[i][0],rate=rates[product];
  const info=document.createElement("div");info.className="jj-plan";
  const link="https://aria.jjcrm27.com/comunicacion-jj?guia="+product;
  info.innerHTML='<a href="'+rate.url+'" target="_blank" rel="noopener noreferrer">'+rate.price+' ↗</a><p>'+rate.limit+' <strong>Alternativa</strong> · '+rate.alternative+'</p><a href="https://wa.me/?text='+encodeURIComponent(name+" · Guía de IA de Timón Face "+link)+'" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>';
  const share=info.querySelector("a:last-child");
  share.className="jj-send";share.setAttribute("aria-label","Compartir reseña por WhatsApp");
  review.querySelector("small").prepend(share);
  review.querySelector(".jj-links").after(info);
  if(matchMedia("(max-width:360px)").matches)review.querySelector("details").open=false;
 }
 choices.forEach((b,i)=>b.onclick=()=>read(i));
 open.onclick=()=>{switchMode(0);read(selected);box.showModal();box.scrollTop=0};
 review.addEventListener("click",event=>{
  if(event.target.closest('a:not([target])'))history.replaceState({...history.state,jjGuide:selected},"");
 });
 window.addEventListener("pageshow",()=>{
  const direct=items.findIndex(r=>r[0]===new URLSearchParams(location.search).get("guia"));
  const i=history.state?.jjGuide??direct;
  if(Number.isInteger(i)&&items[i]){
   history.replaceState({...history.state,jjGuide:null},"");
   read(i);if(!box.open)box.showModal();
   (picker.offsetWidth?picker:choices[i]).focus({preventScroll:true});box.scrollTop=0;
  }
 });
})();