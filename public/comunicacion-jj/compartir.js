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
 ]
];
 const icon=id=>'<img width="26" height="26" alt="" src="/comunicacion-jj/guia-ia/'+id+'.svg">';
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
  review.innerHTML='<small>'+name+' · JJ27 · 30 dic 2026</small><h2>'+heading+'</h2><p>'+copy+'</p><details class="jj-example" open><summary>Ejemplo para probar</summary><blockquote>'+example+'</blockquote></details><strong>Aprende más</strong><div class="jj-links"><a href="'+url+'" target="_blank" rel="noopener noreferrer">'+tutorial+' ↗</a><a href="skills.html?q='+encodeURIComponent(skill)+'#'+id+'">Skill · '+skill+'</a><a href="curso.html">Curso JJ27</a><a href="skills.html">Todos los skills</a></div><small>'+traffic+' · <a href="https://www.similarweb.com/top-websites/ai-chatbots-and-tools/" target="_blank" rel="noopener noreferrer">Similarweb ↗</a> · Chatbots y herramientas de IA · nov 2026. Tráfico web consultado el 30 dic 2026.</small>';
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
