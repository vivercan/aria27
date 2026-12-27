"use strict";
(() => {
 const examples={
 "qwen-code-0320-graficas-tablas":["CSV por sucursal","Gráfica filtrada","chart"],
 "hellocloud-zdr-llmjp42-api":["Petición a la API","Respuesta del modelo","code"],
 "trinity-111-playbooks":["Tarea del agente","Flujo con scripts","flow"],
 "kimi-k32-flash-openrouter":["Consulta a la API","Respuesta de Kimi","code"],
 "copilot-jetbrains-cron-20261224":["Horario definido","Tarea automática","flow"],
 "google-adk-mcp-conciliacion-20261222":["Pedidos y recepciones","Diferencias de inventario","chart"],
 "happyshrimp-20-20261225":["Instrucción musical","Pista de audio","audio"],
 "kling-flash-alibaba-beijing-20261225":["Texto e imagen","Clip de video","video"],
 "nano-code2video-harness-20261224":["Código de escena","Video 3D editable","video"],
 "deepseek-search-imagenes-20261225":["Imagen de referencia","Imágenes similares","image"],
 "ling-33-flash":["Texto e imágenes","Análisis multimodal","doc"],
 "llm-jp-live-v1":["Voz en japonés","Respuesta simultánea","audio"],
 "llm-jp-42-8b":["Pregunta difícil","Respuesta razonada","code"],
 "chatporteur-030-dictado-local":["Pregunta por voz + foto","Respuesta local","audio"],
 "microsprite-espanol-dos-cuadros":["Sprite por capas","Animación editable","image"],
 "microsprite":["Dibujo por capas","Cambiar color / animar","image"],
 "chatporteur":["Voz + imagen","Respuesta local en Mac","audio"],
 "local-rag":["Blogs y documentos","Respuesta con fuentes","doc"],"spamml":["Correo recibido","Señales de sospecha","doc"],
 "ravens":["Tarea y pendientes","Continuidad entre agentes","flow"],"findchats":["Chats exportados","Respuesta localizada","doc"],
 "trama":["Plan del agente","Paso corregido","flow"],"rowsurf":["Tabla de prospectos","Prioridad y motivo","chart"],
 "pintaste":["Referencias visuales","Reglas de diseño","image"],"opencode":["Revisión de código","Registro compartible","code"],
 "n8n-werk":["Boceto de flujo","Prototipo corregido","flow"],"noyce":["Tarea de código","Agentes coordinados","flow"],
 "lmsafe":["Modelos y datos","Biblioteca local","doc"],"snapverto":["Foto de etiqueta","Texto traducido","image"],
 "capyrun":["Instrucción","Pequeña app de Mac","code"],"gpt-live-12":["Pantalla y conversación","Comparación en vivo","video"],
 "patchbay":["Agentes locales","Estado de sesiones","chart"],"norynta-audit":["Conversaciones y cobros","Costos revisados","chart"],
 "host-headroom":["Procesos de la PC","Capacidad disponible","chart"],"gemini-live-duplex-1":["Instrucción por voz","Respuesta corregida","audio"],
 "muse-video-2":["Anuncio en video","Plano modificado","video"],"pixverse-v7":["Foto + guion","Anuncio por planos","video"],
 "lyria-4":["Melodía de referencia","Variantes de cortinilla","audio"],"diffusers-js":["Instrucción visual","Boceto en tu equipo","image"],
 "claude-widgets":["Datos de trabajo","Pendientes en inicio","chart"],"sakana-code":["Dos hojas de cálculo","Diferencias explicadas","chart"],
 "skydive-mac":["Instrucción","Operación supervisada","flow"],"cohere-transcribe":["Llamada grabada","Texto con tiempos","audio"],
 "dify":["Consulta de agente","Cotización con límites","flow"],"deepseek-flash":["Dos herramientas","Propuesta con datos","flow"],
 "qwen-code":["Archivo por importar","Dos reglas comparadas","code"],"ace-music":["Descripción musical","Dos pistas posibles","audio"],
 "promptfoo-evaluaciones":["Casos de prueba","Comparación de modelos","chart"],"openai-python-multimedia":["Audio o video","Análisis vía API","video"],
 "gemini-plugins-negocios":["Tarea de negocio","Apps y habilidades","flow"],"gemini-transcribe-1":["Grabación","Texto por palabra","audio"],
 "langchain-busqueda-herramientas":["Tarea del agente","Herramienta elegida","flow"],"skill-creator":["Petición repetitiva","Skill reutilizable","doc"],
 "pruebas":["Conversaciones simuladas","Resultados de pruebas","chart"],"docling":["PDF y tabla","Datos estructurados","doc"],
 "freehand":["Objetivo de desarrollo","Tarea con tiempo y costo","code"],"spec":["Solicitud de desarrollo","Plan ejecutable","doc"],
 "xlsx":["Hoja de cálculo","Tabla limpia y editable","chart"],"flows":["Eventos y aplicaciones","Flujo automatizado","flow"],
 "playwright":["Página web","Comprobación de interfaz","code"],"skills":["Necesidad del agente","Skill instalable","doc"],
 "notebook":["Documentos elegidos","Material de trabajo","doc"],"agents":["Instrucción y herramientas","Registro de acciones","flow"]
 };
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n};
 const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 function info(id,title,category){
   if(examples[id])return examples[id];
   const t=norm(title);
   const pairs=[
    [/transcri|subtitul|dicta|doblaje|voz|audio|musica|sonido|grabacion|microfono/,"Audio o instrucción","audio"],
    [/video|escena|encuadre|animacion|fotograma/,"Material visual","video"],
    [/imagen|foto|diseno|vector|captura|ilustra/,"Material visual","image"],
    [/tabla|factura|precio|cost[oó]|grafica|csv|medir|compar|evalua|estadistic|datos/,"Datos o casos","chart"],
    [/documento|pdf|informe|texto|traduccion|fuentes|resumen|notas|correo/,"Contenido de trabajo","doc"],
    [/agente|automatiza|flujo|herramienta|workflow|mcp|tarea/,"Tarea o instrucción","flow"],
    [/codigo|program|terminal|repo|api|modelo|pesos|inferencia|gpu/,"Código o consulta","code"]
   ];
   const matched=pairs.find(p=>p[0].test(t));const kind=matched?.[2]||"doc";
   // El título describe lo anunciado; no inventamos una salida ni una prueba.
   const clean=String(title||category||"Consulta la explicación").trim();
   return [matched?.[1]||category||"Novedad",clean,kind];
 }
 const validVideo=p=>typeof p==="string"&&/^(?:fuentes|medios|demos-catalogo)\/[\w.-]+\.mp4$/i.test(p);
 const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);if(e.target.isConnected)previewFrame(e.target)}},{rootMargin:"100px"}):null;
 function previewFrame(a){
   const path=a.dataset.video;if(!validVideo(path))return;
   const v=el("video","reader-frame");v.muted=true;v.playsInline=true;v.preload="metadata";v.setAttribute("aria-hidden","true");
   v.addEventListener("loadedmetadata",()=>{if(Number.isFinite(v.duration)&&v.duration>1)v.currentTime=Math.min(v.duration-.25,Math.max(.4,v.duration*.43));},{once:true});
   v.addEventListener("seeked",()=>{if(!a.isConnected||!v.videoWidth)return;a.insertBefore(v,a.querySelector(".reader-visual-body"));a.classList.add("has-frame");},{once:true});
   v.src=path;v.load();
 }
 function visual(id,title,category,hasVideo,href){
   const [input,out,kind]=info(id,title,category);
   const a=el("a","reader-visual reader-"+kind);a.href=href;a.setAttribute("aria-label",(hasVideo?"Ver explicación y vídeo: ":"Ver explicación: ")+title);
   a.append(el("span","reader-visual-kicker","USO ILUSTRATIVO"));
   const body=el("div","reader-visual-body"),glyph=el("div","reader-glyph");glyph.setAttribute("aria-hidden","true");
   for(let j=0;j<5;j++)glyph.append(el("i"));
   const labels=el("div","reader-visual-labels");labels.append(el("span",null,input),el("strong",null,out));body.append(glyph,labels);a.append(body);
   if(hasVideo)a.append(el("span","reader-visual-video","▶ Vídeo disponible"));
   if(validVideo(hasVideo)){a.dataset.video=hasVideo;observer?.observe(a);}
   return a;
 }
 function href(type,id,date){return "ficha.html?tipo="+encodeURIComponent(type)+"&id="+encodeURIComponent(id)+(date?"&fecha="+encodeURIComponent(date):"");}
 window.SignalReader={visual,href,info};
})();
