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
 const sync=()=>{for(const box of wraps)box.open=!small.matches&&!box.classList.contains("jj-tools")&&!box.querySelector("#avance")};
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
 const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='/comunicacion-jj/compacta.css';document.head.append(sheet);
 const tabs=document.querySelector('#hallazgos[aria-label="Vistas"]');
 if(tabs){const directory=document.createElement('a');directory.href='/comunicacion-jj/directorio.html';directory.textContent='Directorio y guías →';directory.style.cssText='display:inline-flex;align-items:center;padding:6px 10px;color:#1044aa;background:white;border:1px solid #748ba8;border-radius:8px;font-size:15px;font-weight:750';tabs.append(directory)}
 const bar=document.getElementById("jj-actions");
 if(!bar||document.getElementById("jj-guide"))return;
 const items=[
 [
  "chatgpt",
  "ChatGPT",
  "Calcular ventas",
  "¿Cuánto crecieron tus ventas?",
  "ChatGPT es un asistente al que le escribes como en un chat. Puede explicar una cuenta paso a paso, redactar un correo o ayudarte a estudiar.",
  "En mayo vendí 80 cajas y en junio 100. ¿Cuántas más vendí y cuánto crecí en porcentaje? Explícamelo paso a paso.",
  "report-builder",
  "Diseño de reportes",
  "https://help.openai.com/es-419/articles/8437071-data-analysis-with-chatgpt",
  "Analizar datos en ChatGPT"
 ],
 [
  "gemini",
  "Gemini",
  "Aprender un tema",
  "¿Qué significa LLM?",
  "Gemini es el asistente de Google. Pídele una explicación a tu nivel y luego una pregunta para saber si la entendiste.",
  "Explícame qué es un modelo de lenguaje con un ejemplo de la vida diaria. Después hazme una pregunta y espera mi respuesta.",
  "account-research",
  "Investigación de cuentas",
  "https://support.google.com/gemini/answer/15719111?hl=es-ES",
  "Investigar con Deep Research"
 ],
 [
  "claude",
  "Claude",
  "Escribir mejor",
  "Convierte una nota en un correo",
  "Claude es un asistente de escritura. Dale las ideas en bruto y dile quién va a leerlas y qué tono buscas.",
  "Escribe un correo amable de tres líneas. El pedido llega el jueves. Pide confirmar quién lo recibirá. No prometas una hora.",
  "status-report",
  "Informe de estatus",
  "https://support.claude.com/es/articles/9519177-como-puedo-crear-y-gestionar-proyectos",
  "Crear y gestionar proyectos"
 ],
 [
  "deepseek",
  "DeepSeek",
  "Resolver problemas",
  "¿Cuántos viajes necesitas?",
  "DeepSeek es un chat que te ayuda a razonar. Sirve para dividir un problema en pasos sin programar.",
  "Necesito mover 35 cajas. En cada viaje caben 12. ¿Cuántos viajes necesito y cuántas cajas van en cada uno?",
  "skill-creator",
  "Skill Creator",
  "https://api-docs.deepseek.com/",
  "Primera petición a la API · inglés"
 ],
 [
  "perplexity",
  "Perplexity",
  "Verificar un dato",
  "Encuentra el origen de una cifra",
  "Perplexity es un buscador que responde con enlaces. Úsalo cuando necesites comprobar quién publicó un dato.",
  "¿Cuántos habitantes tenía México en el Censo de 2020? Dame el enlace directo al INEGI y el año de la medición.",
  "search-strategy",
  "Estrategia de búsqueda de evidencia",
  "https://www.perplexity.ai/es-MX/hub/blog/getting-started-with-perplexity",
  "Primeros pasos en Perplexity"
 ],
 [
  "copilot",
  "Microsoft 365 Copilot",
  "Ordenar acuerdos",
  "¿Quién quedó de hacer qué?",
  "Copilot te ayuda a trabajar con notas y documentos de Microsoft 365. Para esta prueba basta pegar dos acuerdos en el chat.",
  "Haz una tabla con responsable, tarea y fecha. Ana entrega el informe el martes. Luis revisa el presupuesto sin fecha acordada.",
  "call-summary",
  "Resumen de llamada",
  "https://support.microsoft.com/es-es/microsoft-365-copilot/copilot-tutorial-start-using-copilot",
  "Empezar con Microsoft 365 Copilot"
 ],
 [
  "notebooklm",
  "Gemini Notebook",
  "Estudiar notas",
  "Pregúntale a tus propios apuntes",
  "Gemini Notebook organiza material de estudio. Crea un cuaderno, añade el ejemplo como fuente de texto y pregunta «¿Cuándo abre y cuánto cuesta entrar?»",
  "El museo abre de martes a domingo de 10 a 17 horas. Los lunes permanece cerrado.",
  "research-summarizer",
  "Resumen de investigación",
  "https://support.google.com/gemininotebook/answer/16206563?hl=es",
  "Crear un cuaderno con fuentes"
 ],
 [
  "huggingface",
  "Hugging Face",
  "Probar modelos",
  "Prueba una demostración de IA",
  "Hugging Face reúne modelos y demostraciones creadas por la comunidad. En Spaces busca una de traducción de español a inglés y pega esta frase.",
  "La reunión se movió al viernes a las nueve de la mañana.",
  "agent-designer",
  "Diseño de agentes",
  "https://huggingface.co/learn/agents-course/es/unit0/introduction",
  "Curso de agentes en español"
 ],
 [
  "mistral",
  "Mistral Vibe",
  "Editar textos",
  "Acorta un aviso sin perder detalles",
  "Mistral Vibe permite conversar y editar borradores. Es útil cuando necesitas quitar palabras sin cambiar el sentido.",
  "Reduce a menos de 12 palabras este aviso. Por mantenimiento, el viernes la tienda cerrará a las cuatro de la tarde.",
  "copy-editing",
  "Edición de textos comerciales",
  "https://docs.mistral.ai/vibe/work/web/files-and-canvas",
  "Usar archivos y Canvas · inglés"
 ],
 [
  "firefly",
  "Adobe Firefly",
  "Crear imágenes",
  "Diseña la foto de un anuncio",
  "Firefly genera imágenes a partir de palabras. Abre Texto a imagen, pega la descripción y pulsa Generar.",
  "Fotografía de producto de una taza azul marino sobre fondo blanco, luz de ventana lateral, espacio libre a la izquierda, sin letras.",
  "cinematic-shot-prompting",
  "Diseño de tomas",
  "https://helpx.adobe.com/es/firefly/web/work-with-images/generate-images/generate-images-from-text-descriptions.html",
  "Crear imágenes desde texto"
 ],
 [
  "grok",
  "Grok",
  "Seguir noticias",
  "¿Es noticia o rumor?",
  "Grok es un asistente de xAI. Pídele que busque la publicación original antes de compartir una noticia que viste en redes.",
  "Busca un anuncio reciente de la NASA sobre la Luna. Indica fecha, enlace oficial y qué queda por confirmar.",
  "search-strategy",
  "Estrategia de búsqueda",
  "https://help.x.com/es/using-x/about-grok",
  "Guía de Grok"
 ],
 [
  "meta",
  "Meta AI",
  "Enviar mensajes",
  "Cambia una cita por WhatsApp",
  "Meta AI es un asistente para consultas cotidianas. Puedes usarlo en la web o en WhatsApp si aparece en tu cuenta.",
  "Escribe dos mensajes de menos de 30 palabras para mover una cita del lunes al martes a las cinco de la tarde. Uno formal y otro cercano.",
  "copy-editing",
  "Edición de textos",
  "https://about.fb.com/ltam/news/2024/07/meta-ai-es-ahora-multilingue-mas-creativa-e-inteligente/",
  "Guía de Meta AI"
 ],
 [
  "elevenlabs",
  "ElevenLabs",
  "Dar voz a un texto",
  "Escucha cómo suena tu anuncio",
  "ElevenLabs convierte texto en voz. Elige una voz en español y genera el audio con el anuncio de ejemplo.",
  "Este sábado abrimos de nueve a dos. Te esperamos en el local doce.",
  "copy-editing",
  "Edición de guiones",
  "https://elevenlabs.io/docs/es/eleven-creative/playground/text-to-speech",
  "Guía de ElevenLabs"
 ],
 [
  "gamma",
  "Gamma",
  "Hacer diapositivas",
  "Crea tu primera presentación",
  "Gamma transforma tus notas en diapositivas. En Crear con IA elige Presentación y pega este ejemplo.",
  "Crea tres diapositivas. En mayo vendimos 80 cajas, en junio 100 y la meta de julio es 110. Muestra el avance y lo que falta.",
  "frontend-slides",
  "Presentaciones",
  "https://help.gamma.app/es/articles/7838093-como-creo-una-nueva-presentacion-documento-o-pagina-web-en-gamma",
  "Guía de Gamma"
 ]
];
 // Solo el editor puede habilitar un enlace emitido y comprobado en el panel de JJ.
 // Copiar la URL completa y el identificador público exacto. Nunca poner claves de API.
 const partners=new Map([
  ["elevenlabs",{href:"",referralId:"",hosts:["try.elevenlabs.io","elevenlabs.io"]}],
  ["gamma",{href:"",referralId:"",hosts:["gamma.app"]}]
 ]);
 function approvedLink(product){
  const entry=partners.get(product);
  if(!entry?.href||!entry.referralId?.trim())return;
  try{
   const url=new URL(entry.href);
   if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash||!entry.hosts.includes(url.hostname))return;
   const id=entry.referralId;
   if(!/^[A-Za-z0-9._~-]+$/.test(id))return;
   const path=url.pathname.split("/").filter(Boolean);
   const fields=[...url.searchParams];
   if(fields.some(([key,value])=>/redirect|return|dest|target|url|next/i.test(key)||/[:/\\]/.test(value)))return;
   if((path.length===1&&path[0]===id)||fields.some(([key,value])=>/^(ref|via|from|ps_partner_key|partner|aff|partner_key)$/i.test(key)&&value===id&&url.searchParams.getAll(key).length===1))return url.href;
  }catch{/* Un enlace incompleto conserva el acceso oficial. */}
 }
 const firstSteps=[
 [
  "https://chatgpt.com/",
  "Son 20 cajas más. Al dividir 20 entre las 80 del inicio obtienes 25 %."
 ],
 [
  "https://gemini.google.com/app",
  "Debe explicar que aprende patrones del lenguaje y puede equivocarse aunque suene seguro."
 ],
 [
  "https://claude.ai/new",
  "Debe mencionar el jueves y pedir un nombre sin inventar un horario."
 ],
 [
  "https://chat.deepseek.com/",
  "Tres viajes con 12, 12 y 11 cajas. Comprueba que sumen 35."
 ],
 [
  "https://www.perplexity.ai/",
  "Abre el enlace del INEGI. Busca el total nacional de 2020 y compáralo con la respuesta."
 ],
 [
  "https://m365.cloud.microsoft/chat",
  "La tabla debe dejar pendiente la fecha de Luis. Si tu empresa requiere licencia, prueba con Claude."
 ],
 [
  "https://notebook.google.com/",
  "Debe indicar el horario y advertir que el texto no menciona el precio."
 ],
 [
  "https://huggingface.co/spaces",
  "Comprueba que conserve Friday y 9 a.m. Usa datos ficticios en las demostraciones públicas."
 ],
 [
  "https://chat.mistral.ai/",
  "Verifica que conserve el viernes, las cuatro de la tarde y el motivo."
 ],
 [
  "https://firefly.adobe.com/",
  "La taza debe quedar a la derecha para que puedas añadir tu titular a la izquierda."
 ],
 [
  "https://grok.com/",
  "Abre nasa.gov y revisa la fecha. Descarta cualquier afirmación que el anuncio no respalde."
 ],
 [
  "https://www.meta.ai/",
  "Los dos deben pedir confirmación del martes a las cinco. Elige uno antes de enviarlo."
 ],
 [
  "https://elevenlabs.io/es/text-to-speech",
  "Escucha la hora y el número del local. Para un anuncio comercial necesitas una licencia adecuada."
 ],
 [
  "https://gamma.app/es",
  "Revisa que el aumento sea del 25 % y que falten 10 cajas para alcanzar la meta."
 ]
];
 const icon=id=>'<img width="26" height="26" alt="" src="/comunicacion-jj/guia-ia/'+id+'.svg">';
 const open=document.createElement("button");
 open.id="jj-discover";open.type="button";open.setAttribute("aria-haspopup","dialog");
 open.innerHTML='<span>'+items.slice(0,3).map(row=>icon(row[0])).join("")+'</span>Guía de IA';
 bar.append(open);
 const box=document.createElement("dialog");
 box.id="jj-guide";box.setAttribute("aria-labelledby","jj-question");
 box.innerHTML='<form method="dialog"><strong id="jj-question">¿Qué IA te conviene?</strong><button autofocus>Cerrar ×</button></form><button type="button" id="jj-picker" aria-expanded="false" aria-controls="jj-ais"></button><div class="jj-options" id="jj-ais">'+items.map(([id,name,task])=>'<button type="button">'+icon(id)+'<span>'+name.replace('Microsoft 365 Copilot','Copilot 365')+'<small>'+task+'</small></span></button>').join("")+'</div><div class="jj-review" aria-live="polite"></div>';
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
  "free": true,
  "price": "Chat gratis · Conexión para programadores de pago",
  "url": "https://api-docs.deepseek.com/quick_start/pricing",
  "limit": "Conectar el modelo a otra aplicación tiene un costo por uso.",
  "benefit": "Resuelve un problema paso a paso en el chat.",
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
  "alternative": "DeepSeek para resolver un problema en el chat."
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
 },
 "grok": {
  "id": "grok",
  "free": true,
  "price": "Gratis con límites",
  "url": "https://x.ai/pricing",
  "limit": "El uso disponible varía según el plan.",
  "benefit": "¿Es noticia o rumor?",
  "alternative": "Perplexity para buscar fuentes."
 },
 "meta": {
  "id": "meta",
  "free": true,
  "price": "Chat gratuito",
  "url": "https://about.fb.com/ltam/news/2026/09/presentamos-meta-one-un-servicio-de-suscripcion-con-mas-funciones-e-ia-para-crear-conectar-y-destacar/",
  "limit": "Las funciones dependen del país y de la cuenta.",
  "benefit": "Cambia una cita por WhatsApp",
  "alternative": "Claude para un correo más largo."
 },
 "elevenlabs": {
  "id": "elevenlabs",
  "free": true,
  "price": "Gratis para uso personal",
  "url": "https://elevenlabs.io/es/pricing",
  "limit": "El plan gratuito tiene créditos limitados y excluye el uso comercial.",
  "benefit": "Escucha cómo suena tu anuncio",
  "alternative": "Graba tu propia voz con el teléfono."
 },
 "gamma": {
  "id": "gamma",
  "free": true,
  "price": "Gratis con créditos iniciales",
  "url": "https://gamma.app/es/pricing",
  "limit": "Hasta 10 tarjetas por instrucción en el plan gratuito.",
  "benefit": "Crea tu primera presentación",
  "alternative": "ChatGPT para preparar el guion."
 }
};
 const tasks={
  todas:["Todas las tareas",items.map(r=>r[0])],
  contraste:["Grok vs. Claude",["grok","claude"]],
  datos:["Analizar tablas",["chatgpt","mistral"]],
  fuentes:["Investigar con fuentes",["perplexity","gemini","grok"]],
  redactar:["Redactar y revisar",["claude","mistral","chatgpt","meta"]],
  archivos:["Consultar documentos",["notebooklm","mistral","claude"]],
  equipo:["Preparar una reunión",["copilot","claude"]],
  voz:["Dar voz a un texto",["elevenlabs"]],
  presentar:["Crear diapositivas",["gamma"]],
  calcular:["Resolver problemas",["deepseek","chatgpt"]],
  desarrollo:["Programar con IA",["huggingface","deepseek"]],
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
   const dev=task.value==="desarrollo"||id==="huggingface";
   return (money.value==="all"||(rates[id].free&&!(id==="deepseek"&&task.value==="desarrollo"))===(money.value==="free"))&&(level.value==="all"||dev===(level.value==="dev"));
  });
  const versus=ids.length===2?'<div class="jj-showdown">'+ids.map(id=>'<div>'+icon(id)+'<strong>'+items.find(row=>row[0]===id)[1]+'</strong></div>').join('<b>VS</b>')+'</div>':'';
  results.innerHTML='<div class="jj-status"><strong role="status">'+(ids.length?ids.length+' '+(ids.length===1?'opción':'opciones'):'Sin coincidencias')+'</strong><button type="button" class="jj-reset">Quitar filtros</button></div><small>'+(ids.length?'31 dic 2026 · Precios según región.':'Cambia la tarea, el presupuesto o la experiencia.')+'</small>'+versus+'<div class="jj-match '+(ids.length===2?'jj-pair':'')+'">'+ids.map(id=>{
   const i=items.findIndex(row=>row[0]===id),r=rates[id];
   let benefit=task.value==="desarrollo"&&id==="deepseek"?"Conecta una aplicación al modelo. Esta función es de pago.":r.benefit;
   if(task.value==="imagen"&&id==="chatgpt")benefit="Boceta la escena y ajusta la imagen mediante instrucciones.";
   if(task.value==="equipo"&&id==="claude")benefit="Prepara una minuta a partir de notas que tú aportes.";
   if(task.value==="archivos"&&id==="claude")benefit="Contrasta los archivos que guardaste en tu proyecto.";
   if(task.value==="redactar"&&id==="chatgpt")benefit="Transforma tus notas en un informe y ajusta el tono.";
   if(task.value==="datos"&&id==="mistral")benefit="Analiza una tabla y prepara un informe.";
   if(task.value==="contraste")benefit=id==="grok"?"Busca el anuncio original y compara la fecha con lo que viste en redes.":"Pega el anuncio y pide un resumen que separe lo confirmado de las dudas.";
   const price=money.value==="free"?"Plan gratis ↗":r.price+" ↗";
  return '<section><h3>'+icon(id)+items[i][1]+'</h3><a target="_blank" rel="noopener noreferrer" href="'+r.url+'">'+price+'</a><p class="jj-benefit">'+benefit+'</p><p><strong>Límite</strong> · '+r.limit+'</p><a class="jj-get" href="'+firstSteps[i][0]+'" target="_blank" rel="noopener noreferrer">Obtener '+items[i][1]+'</a><button type="button" data-review="'+i+'">Ver reseña →</button></section>';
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
  ].map(([title,path,list])=>'<section><h3>'+title+'</h3>'+list.map((domain,i)=>domain?'<p class="jj-rank"><strong>'+(i+1)+'</strong> '+domain+' <a class="jj-get" href="https://'+domain+'/" target="_blank" rel="noopener noreferrer" aria-label="Obtener · '+domain+'">Obtener</a></p>':'<p class="jj-rank"><strong>2</strong> Omitido por contenido para adultos</p>').join("")+'<a target="_blank" rel="noopener noreferrer" href="https://www.similarweb.com/top-websites/'+path+'/">Ver en Similarweb ↗</a></section>').join("")+'</div><p>Sin cambios de puesto frente a octubre · Consulta del 31 dic 2026.</p><h2 class="jj-change">¿Quién gana visitas?</h2><p>Semrush · Visitas estimadas de noviembre frente a octubre de 2026. Cada barra parte de cero.</p><div class="jj-axis"><span>← Bajan</span><span>0</span><span>Suben →</span></div><div class="jj-growth">'+[["huggingface.co",8.45],["claude.ai",6.89],["mistral.ai",4.08],["deepseek.com",-3.53],["chatgpt.com",-6.21],["gemini.google.com",-6.23],["perplexity.ai",-7.5]].map(([domain,change])=>'<a href="https://www.semrush.com/website/'+domain+'/overview/" target="_blank" rel="noopener noreferrer">'+domain+'<span class="jj-meter" aria-hidden="true"><i style="width:'+Math.abs(change)*5+'%;'+(change<0?'right:50%;background:#7046a8':'left:50%')+'"></i></span><b>'+(change>0?"+":"")+change+' %</b></a>').join("")+'</div>';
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
  const [destination,check]=firstSteps[i];
  review.innerHTML='<small>'+name+' · JJ27 · 31 dic 2026</small><div class="jj-do"><h2>'+heading+'</h2><p>'+copy+'</p><p class="jj-first">Copia el ejemplo y pégalo en la herramienta.</p><div class="jj-actions-start"><button type="button">Copiar ejemplo</button><a class="jj-get" href="'+destination+'" target="_blank" rel="noopener noreferrer">Obtener '+name+' ↗</a></div></div><details class="jj-example" open><summary>Ejemplo para copiar</summary><blockquote>'+example+'</blockquote><p class="jj-check"><strong>Comprueba el resultado</strong><br>'+check+'</p></details><details class="jj-terms"><summary>¿Qué es un LLM y qué es una app de IA?</summary><p>Un LLM es un modelo de lenguaje. Aprende patrones de muchos textos y los usa para generar respuestas. La app es donde escribes o hablas con él. Una misma app puede usar varios modelos, buscar en internet o crear imágenes. Verifica los datos importantes.</p><p>Una API permite que dos programas se comuniquen. Un skill reúne instrucciones para una tarea. Puedes empezar aquí sin instalar ninguno.</p></details><strong>Aprende más</strong><div class="jj-links"><a href="'+url+'" target="_blank" rel="noopener noreferrer">'+tutorial+' ↗</a><a href="skills.html?q='+encodeURIComponent(skill)+'#'+id+'">Skill · '+skill+'</a><a href="curso.html">Curso JJ27</a><a href="skills.html">Todos los skills</a><a href="directorio.html">Directorio y guías</a></div><small>'+traffic+' · <a href="https://www.similarweb.com/top-websites/ai-chatbots-and-tools/" target="_blank" rel="noopener noreferrer">Similarweb ↗</a> · Chatbots y herramientas de IA · nov 2026. Tráfico web consultado el 31 dic 2026.</small>';
  const product=items[i][0],rate=rates[product];
  const tracked=approvedLink(product);
  if(tracked){
   const action=review.querySelector(".jj-actions-start a");
   const notice=document.createElement("p");
   notice.id="jj-commission";
   notice.textContent=(product==="gamma"?"#GammaPartner · ":"")+"Enlace de afiliado. Si contratas "+name+" desde este botón, JJ27 puede recibir una comisión.";
   action.parentElement.before(notice);
   action.href=tracked;
   action.rel="noopener sponsored";
   action.setAttribute("aria-describedby",notice.id);
  }
  const info=document.createElement("div");info.className="jj-plan";
  const link="https://aria.jjcrm27.com/comunicacion-jj?guia="+product;
  info.innerHTML='<a href="'+rate.url+'" target="_blank" rel="noopener noreferrer">'+rate.price+' ↗</a><p>'+rate.limit+' <strong>Alternativa</strong> · '+rate.alternative+'</p><a href="https://wa.me/?text='+encodeURIComponent(name+" · Guía de IA de Timón Face "+link)+'" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>';
  const share=info.querySelector("a:last-child");
  share.className="jj-send";share.setAttribute("aria-label","Compartir reseña por WhatsApp");
  review.querySelector("small").prepend(share);
  review.querySelector(".jj-links").after(info);
  const copyButton=review.querySelector(".jj-actions-start button");
  copyButton.onclick=async()=>{
   review.querySelector(".jj-example").open=true;
   try{await navigator.clipboard.writeText(example);copyButton.textContent="Copiado ✓"}
   catch{
    const range=document.createRange();range.selectNodeContents(review.querySelector("blockquote"));
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    copyButton.textContent="Copia el texto seleccionado";
   }
  };
 }
 box.addEventListener('close',()=>{
  const current=new URL(location.href);
  if(current.searchParams.has("guia")){
   current.searchParams.delete("guia");
   history.replaceState({...history.state,jjGuide:null},"",current);
  }
 });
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

