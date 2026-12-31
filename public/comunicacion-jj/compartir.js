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
  "¿Qué cambió en tus ventas?",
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
  "De una duda a un informe con fuentes",
  "Úsalo para explorar un sector antes de una reunión. Revisa el plan de investigación y abre las fuentes antes de citar una cifra.",
  "Compara tres proveedores de transporte refrigerado. Distingue cobertura publicada, precios con fecha y datos que requieren una llamada.",
  "account-research",
  "Investigación de cuentas",
  "https://support.google.com/gemini/answer/15719111?hl=es-ES",
  "Investigar con Deep Research"
 ],
 [
  "claude",
  "Claude",
  "Mantener un proyecto",
  "Una voz común para tus propuestas",
  "Lo elegiría para trabajar con plantillas y reglas de estilo en un proyecto. Sustituye los documentos vencidos para que no reutilice condiciones antiguas.",
  "Con la plantilla y las condiciones vigentes del proyecto, prepara una propuesta de una página. Deja sin completar todo precio no confirmado.",
  "status-report",
  "Informe de estatus",
  "https://support.claude.com/es/articles/9519177-como-puedo-crear-y-gestionar-proyectos",
  "Crear y gestionar proyectos"
 ],
 [
  "deepseek",
  "DeepSeek",
  "Conectar una aplicación",
  "Una primera prueba con la API",
  "Sirve para probar cómo respondería una función de tu aplicación. Empieza con datos ficticios y valida el formato antes de integrarlo. La API puede generar cargos.",
  "Convierte «Entrega el viernes en Querétaro» en campos de destino, fecha y hora. Si un dato es ambiguo, devuélvelo como pendiente.",
  "skill-creator",
  "Skill Creator",
  "https://api-docs.deepseek.com/",
  "Primera petición a la API · inglés"
 ],
 [
  "perplexity",
  "Perplexity",
  "Encontrar fuentes",
  "¿De dónde salió esa cifra?",
  "Lo usaría para rastrear afirmaciones hasta su publicación original. Comprueba que la fuente citada diga lo mismo y cubra el periodo que necesitas.",
  "Busca el último dato de exportaciones de México publicado por INEGI. Dame el periodo, la unidad y el enlace a la tabla original.",
  "search-strategy",
  "Estrategia de búsqueda de evidencia",
  "https://www.perplexity.ai/es-MX/hub/blog/getting-started-with-perplexity",
  "Primeros pasos en Perplexity"
 ],
 [
  "copilot",
  "Microsoft 365 Copilot",
  "Preparar una reunión",
  "De las notas a los acuerdos",
  "Es una opción práctica si tu equipo trabaja en Microsoft 365. La información disponible depende de la licencia y de tus permisos.",
  "Convierte estas notas en un acta breve. Separa acuerdos, responsables y fechas. Marca lo que nadie aceptó expresamente.",
  "call-summary",
  "Resumen de llamada",
  "https://support.microsoft.com/es-es/microsoft-365-copilot/copilot-tutorial-start-using-copilot",
  "Empezar con Microsoft 365 Copilot"
 ],
 [
  "notebooklm",
  "Gemini Notebook",
  "Consultar documentos",
  "Pregúntale a tus propios archivos",
  "El antes llamado NotebookLM resulta útil para estudiar manuales y protocolos. Comprueba la cita contra la versión vigente del documento.",
  "Según estos dos manuales, ¿qué cambió en el proceso de entrega? Cita el apartado de cada versión y señala contradicciones.",
  "research-summarizer",
  "Resumen de investigación",
  "https://support.google.com/gemininotebook/answer/16206563?hl=es",
  "Crear un cuaderno con fuentes"
 ],
 [
  "huggingface",
  "Hugging Face",
  "Aprender sobre agentes",
  "Antes de conectar un agente a tu negocio",
  "Su curso permite entender cuándo un agente necesita una herramienta y cómo evaluar la respuesta. Para practicar con código conviene conocer Python.",
  "Diseña una prueba para un agente que consulta un inventario ficticio. ¿Qué debe responder si el producto no existe?",
  "agent-designer",
  "Diseño de agentes",
  "https://huggingface.co/learn/agents-course/es/unit0/introduction",
  "Curso de agentes en español"
 ]
];
 const logos={copilot:"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 32 32\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#123fbb\"/><path d=\"M7 8h18v12H15l-6 5v-5H7Z\" fill=\"#fff\"/><path d=\"m16 8 2 5 5 1-5 2-2 5-2-5-5-2 5-1Z\" fill=\"#1646bd\"/><path d=\"M24 2v8m-4-4h8\" stroke=\"#bafa39\" stroke-width=\"2\"/></svg>","chatgpt":"<svg fill=\"#000000\" fill-rule=\"evenodd\" height=\"96\" viewBox=\"0 0 24 24\" width=\"96\" xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"24\" height=\"24\" fill=\"#fff\"/><title>OpenAI</title><path d=\"M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z\"></path></svg>","claude":"<svg height=\"96\" viewBox=\"0 0 24 24\" width=\"96\" xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"24\" height=\"24\" fill=\"#fff\"/><title>Claude</title><path d=\"M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z\" fill=\"#D97757\" fill-rule=\"nonzero\"></path></svg>","gemini":"<svg height=\"96\" viewBox=\"0 0 24 24\" width=\"96\" xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"24\" height=\"24\" fill=\"#fff\"/><title>Gemini</title><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"#3186FF\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#lobe-icons-gemini-0-_R_0_)\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#lobe-icons-gemini-1-_R_0_)\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#lobe-icons-gemini-2-_R_0_)\"></path><defs><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"lobe-icons-gemini-0-_R_0_\" x1=\"7\" x2=\"11\" y1=\"15.5\" y2=\"12\"><stop stop-color=\"#08B962\"></stop><stop offset=\"1\" stop-color=\"#08B962\" stop-opacity=\"0\"></stop></linearGradient><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"lobe-icons-gemini-1-_R_0_\" x1=\"8\" x2=\"11.5\" y1=\"5.5\" y2=\"11\"><stop stop-color=\"#F94543\"></stop><stop offset=\"1\" stop-color=\"#F94543\" stop-opacity=\"0\"></stop></linearGradient><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"lobe-icons-gemini-2-_R_0_\" x1=\"3.5\" x2=\"17.5\" y1=\"13.5\" y2=\"12\"><stop stop-color=\"#FABC12\"></stop><stop offset=\".46\" stop-color=\"#FABC12\" stop-opacity=\"0\"></stop></linearGradient></defs></svg>","deepseek":"<svg height=\"96\" viewBox=\"0 0 24 24\" width=\"96\" xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"24\" height=\"24\" fill=\"#fff\"/><title>DeepSeek</title><path d=\"M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 01-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 00-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 01-.465.137 9.597 9.597 0 00-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 001.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 011.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 01.415-.287.302.302 0 01.2.288.306.306 0 01-.31.307.303.303 0 01-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 01-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 01.016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 01-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z\" fill=\"#4D6BFE\"></path></svg>","perplexity":"<svg height=\"96\" viewBox=\"0 0 24 24\" width=\"96\" xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"24\" height=\"24\" fill=\"#fff\"/><title>Perplexity</title><path d=\"M19.785 0v7.272H22.5V17.62h-2.935V24l-7.037-6.194v6.145h-1.091v-6.152L4.392 24v-6.465H1.5V7.188h2.884V0l7.053 6.494V.19h1.09v6.49L19.786 0zm-7.257 9.044v7.319l5.946 5.234V14.44l-5.946-5.397zm-1.099-.08l-5.946 5.398v7.235l5.946-5.234V8.965zm8.136 7.58h1.844V8.349H13.46l6.105 5.54v2.655zm-8.982-8.28H2.59v8.195h1.8v-2.576l6.192-5.62zM5.475 2.476v4.71h5.115l-5.115-4.71zm13.219 0l-5.115 4.71h5.115v-4.71z\" fill=\"#22B8CD\" fill-rule=\"nonzero\"></path></svg>","notebooklm":"<svg fill=\"#000000\" fill-rule=\"evenodd\" height=\"96\" viewBox=\"0 0 24 24\" width=\"96\" xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"24\" height=\"24\" fill=\"#fff\"/><title>NotebookLM</title><path d=\"M11.999 3.14C5.372 3.14 0 8.588 0 15.312v5.828h2.212v-.58c0-2.728 2.178-4.938 4.866-4.938 2.688 0 4.866 2.21 4.866 4.937v.581h2.212v-.58c0-3.967-3.17-7.18-7.078-7.18a6.966 6.966 0 00-4.086 1.318C4.2 12.262 6.687 10.59 9.56 10.59c4.057 0 7.347 3.338 7.347 7.453v3.097h2.212v-3.097c0-5.355-4.28-9.698-9.56-9.698a9.438 9.438 0 00-6.217 2.332C4.984 7.528 8.244 5.383 12 5.383c5.406 0 9.788 4.446 9.788 9.93v5.827H24v-5.828C23.999 8.588 18.627 3.14 11.999 3.14z\"></path></svg>","huggingface":"<svg height=\"96\" viewBox=\"0 0 24 24\" width=\"96\" xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"24\" height=\"24\" fill=\"#fff\"/><title>HuggingFace</title><path d=\"M2.25 11.535c0-3.407 1.847-6.554 4.844-8.258a9.822 9.822 0 019.687 0c2.997 1.704 4.844 4.851 4.844 8.258 0 5.266-4.337 9.535-9.687 9.535S2.25 16.8 2.25 11.535z\" fill=\"#FF9D0B\"></path><path d=\"M11.938 20.086c4.797 0 8.687-3.829 8.687-8.551 0-4.722-3.89-8.55-8.687-8.55-4.798 0-8.688 3.828-8.688 8.55 0 4.722 3.89 8.55 8.688 8.55z\" fill=\"#FFD21E\"></path><path d=\"M11.875 15.113c2.457 0 3.25-2.156 3.25-3.263 0-.576-.393-.394-1.023-.089-.582.283-1.365.675-2.224.675-1.798 0-3.25-1.693-3.25-.586 0 1.107.79 3.263 3.25 3.263h-.003z\" fill=\"#FF323D\"></path><path d=\"M14.76 9.21c.32.108.445.753.767.585.447-.233.707-.708.659-1.204a1.235 1.235 0 00-.879-1.059 1.262 1.262 0 00-1.33.394c-.322.384-.377.92-.14 1.36.153.283.638-.177.925-.079l-.002.003zm-5.887 0c-.32.108-.448.753-.768.585a1.226 1.226 0 01-.658-1.204c.048-.495.395-.913.878-1.059a1.262 1.262 0 011.33.394c.322.384.377.92.14 1.36-.152.283-.64-.177-.925-.079l.003.003zm1.12 5.34a2.166 2.166 0 011.325-1.106c.07-.02.144.06.219.171l.192.306c.069.1.139.175.209.175.074 0 .15-.074.223-.172l.205-.302c.08-.11.157-.188.234-.165.537.168.986.536 1.25 1.026.932-.724 1.275-1.905 1.275-2.633 0-.508-.306-.426-.81-.19l-.616.296c-.52.24-1.148.48-1.824.48-.676 0-1.302-.24-1.823-.48l-.589-.283c-.52-.248-.838-.342-.838.177 0 .703.32 1.831 1.187 2.56l.18.14z\" fill=\"#3A3B45\"></path><path d=\"M17.812 10.366a.806.806 0 00.813-.8c0-.441-.364-.8-.813-.8a.806.806 0 00-.812.8c0 .442.364.8.812.8zm-11.624 0a.806.806 0 00.812-.8c0-.441-.364-.8-.812-.8a.806.806 0 00-.813.8c0 .442.364.8.813.8zM4.515 13.073c-.405 0-.765.162-1.017.46a1.455 1.455 0 00-.333.925 1.801 1.801 0 00-.485-.074c-.387 0-.737.146-.985.409a1.41 1.41 0 00-.2 1.722 1.302 1.302 0 00-.447.694c-.06.222-.12.69.2 1.166a1.267 1.267 0 00-.093 1.236c.238.533.81.958 1.89 1.405l.24.096c.768.3 1.473.492 1.478.494.89.243 1.808.375 2.732.394 1.465 0 2.513-.443 3.115-1.314.93-1.342.842-2.575-.274-3.763l-.151-.154c-.692-.684-1.155-1.69-1.25-1.912-.195-.655-.71-1.383-1.562-1.383-.46.007-.889.233-1.15.605-.25-.31-.495-.553-.715-.694a1.87 1.87 0 00-.993-.312zm14.97 0c.405 0 .767.162 1.017.46.216.262.333.588.333.925.158-.047.322-.071.487-.074.388 0 .738.146.985.409a1.41 1.41 0 01.2 1.722c.22.178.377.422.445.694.06.222.12.69-.2 1.166.244.37.279.836.093 1.236-.238.533-.81.958-1.889 1.405l-.239.096c-.77.3-1.475.492-1.48.494-.89.243-1.808.375-2.732.394-1.465 0-2.513-.443-3.115-1.314-.93-1.342-.842-2.575.274-3.763l.151-.154c.695-.684 1.157-1.69 1.252-1.912.195-.655.708-1.383 1.56-1.383.46.007.889.233 1.15.605.25-.31.495-.553.718-.694.244-.162.523-.265.814-.3l.176-.012z\" fill=\"#FF9D0B\"></path><path d=\"M9.785 20.132c.688-.994.638-1.74-.305-2.667-.945-.928-1.495-2.288-1.495-2.288s-.205-.788-.672-.714c-.468.074-.81 1.25.17 1.971.977.721-.195 1.21-.573.534-.375-.677-1.405-2.416-1.94-2.751-.532-.332-.907-.148-.782.541.125.687 2.357 2.35 2.14 2.707-.218.362-.983-.42-.983-.42S2.953 14.9 2.43 15.46c-.52.558.398 1.026 1.7 1.803 1.308.778 1.41.985 1.225 1.28-.187.295-3.07-2.1-3.34-1.083-.27 1.011 2.943 1.304 2.745 2.006-.2.7-2.265-1.324-2.685-.537-.425.79 2.913 1.718 2.94 1.725 1.075.276 3.813.859 4.77-.522zm4.432 0c-.687-.994-.64-1.74.305-2.667.943-.928 1.493-2.288 1.493-2.288s.205-.788.675-.714c.465.074.807 1.25-.17 1.971-.98.721.195 1.21.57.534.377-.677 1.407-2.416 1.94-2.751.532-.332.91-.148.782.541-.125.687-2.355 2.35-2.137 2.707.215.362.98-.42.98-.42S21.05 14.9 21.57 15.46c.52.558-.395 1.026-1.7 1.803-1.308.778-1.408.985-1.225 1.28.187.295 3.07-2.1 3.34-1.083.27 1.011-2.94 1.304-2.743 2.006.2.7 2.263-1.324 2.685-.537.423.79-2.912 1.718-2.94 1.725-1.077.276-3.815.859-4.77-.522z\" fill=\"#FFD21E\"></path></svg>"};
 const icon=id=>logos[id]?'<img width="26" height="26" alt="" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(logos[id])+'">':'<b aria-hidden="true">365</b>';
 const open=document.createElement("button");
 open.id="jj-discover";open.type="button";open.setAttribute("aria-haspopup","dialog");
 open.innerHTML='<span>'+items.slice(0,3).map(row=>icon(row[0])).join("")+'</span>Guía de IA';
 bar.append(open);
 const box=document.createElement("dialog");
 box.id="jj-guide";box.setAttribute("aria-labelledby","jj-question");
 box.innerHTML='<form method="dialog"><strong id="jj-question">¿Qué IA te conviene?</strong><button autofocus>Cerrar ×</button></form><button type="button" id="jj-picker" aria-expanded="false" aria-controls="jj-ais"></button><div class="jj-options" id="jj-ais">'+items.map(([id,name,task])=>'<button type="button">'+icon(id)+'<span>'+name.replace('Microsoft 365 Copilot','Copilot 365')+'<small>'+({chatgpt:"Analizar datos",gemini:"Investigar",claude:"Proyectos",deepseek:"Usar la API",perplexity:"Ver fuentes",copilot:"Reuniones",notebooklm:"Leer archivos",huggingface:"Crear agentes"}[id]||task)+'</small></span></button>').join("")+'</div><div class="jj-review" aria-live="polite"></div>';
 document.body.append(box);
 const choices=Array.from(box.querySelectorAll(".jj-options button")),review=box.querySelector(".jj-review");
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
  review.innerHTML='<small>'+name+' · JJ27 · 30 dic 2026</small><h2>'+heading+'</h2><p>'+copy+'</p><details class="jj-example" open><summary>Ejemplo para probar</summary><blockquote>'+example+'</blockquote></details><strong>Aprende más</strong><div class="jj-links"><a href="'+url+'" target="_blank" rel="noopener noreferrer">'+tutorial+' ↗</a><a href="skills.html?q='+encodeURIComponent(skill)+'#'+id+'">Skill · '+skill+'</a><a href="curso.html">Curso JJ27</a><a href="skills.html">Todos los skills</a></div><small>'+traffic+' · <a href="https://www.similarweb.com/top-websites/ai-chatbots-and-tools/" target="_blank" rel="noopener noreferrer">Similarweb ↗</a> · Chatbots y herramientas de IA, nov 2026. Visitas web, no calidad. Consulta del 30 dic 2026.</small>';
  if(matchMedia("(max-width:360px)").matches)review.querySelector("details").open=false;
 }
 choices.forEach((b,i)=>b.onclick=()=>read(i));
 open.onclick=()=>{read(selected);box.showModal();box.scrollTop=0};
 review.addEventListener("click",event=>{
  if(event.target.closest('a:not([target])'))history.replaceState({...history.state,jjGuide:selected},"");
 });
 window.addEventListener("pageshow",()=>{
  const i=history.state?.jjGuide;
  if(Number.isInteger(i)&&items[i]){
   history.replaceState({...history.state,jjGuide:null},"");
   read(i);if(!box.open)box.showModal();
   (picker.offsetWidth?picker:choices[i]).focus({preventScroll:true});box.scrollTop=0;
  }
 });
})();
