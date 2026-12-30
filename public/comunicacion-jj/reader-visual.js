"use strict";
(() => {
 const examples={
 "skybench-agentes-20261227":["Formularios web","Comparación de agentes","chart"],
 "browsewright-20261227":["Tarea en navegador","Llamada REST repetible","flow"],
 "mimamsa-datasets-20261227":["Conversaciones y preguntas","Datos para siete idiomas","doc"],
 "orso-0143-20261226":["Edición web","Borrador separado","doc"],
 "fitcheck-20261227":["Modelo + GPU","Compatibilidad estimada","chart"],
 "miser-dlp-20261227":["Credenciales en consulta","Filtro de seguridad","flow"],
 "reverhost-20261226":["Proyecto local","Aplicación publicada","code"],
 "buncha-ai-20261226":["Peticiones de IA","Reparto entre equipos","flow"],
 "vikunja-mcp-050":["Lista de tareas","Hasta 25 cambios juntos","flow"],
 "tencent-dspine2-20261225":["Modelo DeepSeek","Menos pasos de generación","code"],
 "omniroute-3856":["Uso de modelos","Tope de gasto por persona","chart"],
 "agentes-chat-0138-buzon-exportacion":["Espacio de agentes","Buzones y respaldos","doc"],
 "mitoco-rag-estructurado-20261225":["Catálogo de documentos","Conteos y comparaciones","chart"],
 "openrouter-3d-alpha-hunyuan36":["Petición a API","Modelo 3D","image"],
 "vercel-vgpu-agentes-validacion-20261224":["Shader generado","Comprobación visual","code"],
 "browsewright":["Página con inventario","Consulta repetible","flow"],
 "orso":["Cambio de contenido","Borrador revisable","doc"],
 "fitcheck":["Modelo + GPU","Compatibilidad estimada","chart"],
 "miser-dlp":["Consulta con datos sensibles","Bloqueo u ocultación","flow"],
 "skybench":["Formularios web","Comparación de agentes","chart"],
 "mimamsa-sft-v1":["Datos de entrenamiento","Conjunto Parquet","doc"],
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
   const outputs={chart:"Analizar y comparar",code:"Desarrollar o consultar",flow:"Ordenar y automatizar",audio:"Procesar sonido",video:"Generar o editar video",image:"Crear o transformar imágenes",doc:"Extraer y organizar información"};
   return [matched?.[1]||"Información",outputs[kind],kind];
 }
 const imagePath=p=>typeof p==="string"&&/^fuentes\/[\w.-]+\.(?:webp|png|jpe?g|svg)$/i.test(p);
 const diagrams={chart:["M3 18h18","M6 16V9","M12 16V4","M18 16v-5"],code:["M9 6l-6 6 6 6","M15 6l6 6-6 6","M14 4l-4 16"],flow:["M3 4h7v6H3z","M14 14h7v6h-7z","M10 7h7v7"],doc:["M6 3h8l4 4v14H6z","M14 3v5h4","M9 12h6","M9 16h6"],audio:["M3 12h2","M7 8v8","M11 4v16","M15 7v10","M19 10v4"],image:["M3 4h18v16H3z","M5 17l5-6 4 4 3-3 3 5","M16 8h.01"],video:["M3 5h18v14H3z","M10 9l5 3-5 3z"]};
 function icon(kind){const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.7");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");
 for(const d of diagrams[kind]||diagrams.doc){const p=document.createElementNS(svg.namespaceURI,"path");p.setAttribute("d",d);svg.append(p)}return svg;}
 // Datos editoriales que acompañan a las seis fichas de la edición del 27 de diciembre.
 const coverStories = {
   browsewright: { style: "stock", caption: "Ejemplo con inventario ficticio", rows: [["Referencia", "B-07"], ["Existencias", "4 unidades"]] },
   orso: { style: "draft", caption: "Ejemplo en Git local", rows: [["Publicado", "8,500"], ["Borrador", "8,900"]] },
   fitcheck: { style: "memory", caption: "Cómo se estima la memoria", rows: [["Pesos del modelo", "+"], ["Caché de contexto", "+"], ["Otros consumos", "="], ["Total estimado", "Memoria requerida"]] },
   "miser-dlp": { style: "redact", caption: "Ejemplo de ocultación", rows: [["Consulta recibida", "Mi clave es DEMO"], ["Consulta filtrada", "Mi clave es ████"]] },
   skybench: { style: "bench", caption: "Pruebas de formularios web", rows: [["ejecuciones", "81"], ["configuraciones", "21"]] },
   "mimamsa-sft-v1": { style: "data", caption: "Datos para entrenar modelos", rows: [["Formato", "Parquet"], ["Contenido", "Preguntas y conversaciones"], ["Idiomas", "7 de India"]] }
 };
 // Ilustraciones explicativas originales. No son capturas de la app ni pruebas.
 const editorialArt = {
   stock: `<rect x="26" y="34" width="207" height="136" rx="13" fill="#fff" stroke="#A9BDE8" stroke-width="2"/><path d="M27 62h205" stroke="#A9BDE8" stroke-width="2"/><circle cx="42" cy="48" r="4" fill="#2563EB"/><circle cx="55" cy="48" r="4" fill="#F59E0B"/><rect x="47" y="78" width="164" height="52" rx="9" fill="#E8EEFF"/><path d="M62 105a11 11 0 1 1 22 0 11 11 0 0 1-22 0m19 8 10 10" stroke="#1D4ED8" stroke-width="3" fill="none" stroke-linecap="round"/><text x="101" y="111" class="big">B-07</text><text x="47" y="151" class="small">Consultar inventario</text><path d="M244 103h38m-10-9 10 9-10 9" class="arrow"/><g transform="translate(299 45)"><rect width="100" height="54" rx="9" fill="#2563EB"/><path d="M50 0v54M0 13h100" fill="none" stroke="#C7D8FF" stroke-width="2"/><rect x="21" y="62" width="73" height="43" rx="8" fill="#11243D"/><path d="M56 62v43M21 75h73" stroke="#BDD0EA" stroke-width="2"/></g><text x="350" y="176" text-anchor="middle" class="big">4 unidades</text>`,
   draft: `<rect x="36" y="39" width="166" height="127" rx="12" fill="#fff" stroke="#A9BDE8" stroke-width="2"/><rect x="36" y="39" width="166" height="32" rx="12" fill="#11243D"/><text x="119" y="60" text-anchor="middle" class="white">Publicado</text><path d="M55 84h100m-100 13h73m-73 48h107" stroke="#C4D2E9" stroke-width="5" stroke-linecap="round"/><text x="119" y="132" text-anchor="middle" class="big">8,500</text><path d="M211 104h25m-9-8 9 8-9 8" class="arrow"/><rect x="248" y="39" width="156" height="127" rx="12" fill="#fff" stroke="#2563EB" stroke-width="2"/><rect x="248" y="39" width="156" height="32" rx="12" fill="#2563EB"/><text x="326" y="60" text-anchor="middle" class="white">Borrador</text><path d="M269 83h103m-103 14h68m-68 47h95" stroke="#C4D2E9" stroke-width="5" stroke-linecap="round"/><rect x="268" y="107" width="116" height="32" rx="7" fill="#FFF0D2"/><text x="326" y="130" text-anchor="middle" class="big">8,900</text><text x="220" y="183" text-anchor="middle" class="small">Revisar antes de publicar</text>`,
   memory: `<g transform="translate(35 44)"><rect width="148" height="112" rx="14" fill="#11243D"/><rect x="30" y="26" width="88" height="60" rx="9" fill="#2563EB"/><path d="M12 20v72M136 20v72M24 12h100M24 100h100" stroke="#8FAFF7" stroke-width="4" stroke-dasharray="10 6"/><text x="74" y="64" text-anchor="middle" class="white" style="font-size:22px">GPU</text></g><path d="M194 100h34m-9-8 9 8-9 8" class="arrow"/><g transform="translate(242 43)"><rect width="164" height="37" rx="7" fill="#2563EB"/><text x="82" y="24" text-anchor="middle" class="white">Modelo</text><rect y="43" width="164" height="31" rx="7" fill="#A8C1FF"/><text x="82" y="64" text-anchor="middle" class="label">Caché</text><rect y="80" width="164" height="29" rx="7" fill="#F8D48C"/><text x="82" y="100" text-anchor="middle" class="label">Otros consumos</text></g><text x="324" y="178" text-anchor="middle" class="small">¿Cabe en memoria?</text>`,
   redact: `<rect x="26" y="57" width="159" height="69" rx="11" fill="#fff" stroke="#C5D2E8" stroke-width="2"/><text x="105" y="79" text-anchor="middle" class="small">Consulta</text><text x="105" y="103" text-anchor="middle" class="code">Clave: DEMO</text><path d="M194 92h17m-8-7 8 7-8 7" class="arrow"/><path d="M220 53 246 62v31c0 19-15 34-26 40-11-6-26-21-26-40V62z" fill="#2563EB"/><path d="m209 92 8 8 15-19" fill="none" stroke="white" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M253 92h17m-8-7 8 7-8 7" class="arrow"/><rect x="280" y="57" width="134" height="69" rx="11" fill="#fff" stroke="#2563EB" stroke-width="2"/><text x="347" y="79" text-anchor="middle" class="small">Filtrada</text><text x="347" y="103" text-anchor="middle" class="code">Clave: ▪▪▪▪</text><text x="220" y="165" text-anchor="middle" class="small">Protege antes de enviar</text>`,
   bench: `<rect x="26" y="36" width="149" height="144" rx="12" fill="#fff" stroke="#A9BDE8" stroke-width="2"/><rect x="45" y="56" width="112" height="13" rx="5" fill="#11243D"/><g fill="#E8EEFF"><rect x="46" y="83" width="20" height="20" rx="4"/><rect x="46" y="113" width="20" height="20" rx="4"/><rect x="46" y="143" width="20" height="20" rx="4"/></g><path d="m50 92 5 5 8-11m-13 36 5 5 8-11m-13 36 5 5 8-11" stroke="#2563EB" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M76 93h62m-62 30h48m-48 30h62" stroke="#C4D2E9" stroke-width="6" stroke-linecap="round"/><text x="230" y="90" text-anchor="middle" class="number">81</text><text x="230" y="112" text-anchor="middle" class="small">ejecuciones</text><path d="M290 52v96" stroke="#A9BDE8" stroke-width="2"/><text x="357" y="90" text-anchor="middle" class="number">21</text><text x="357" y="112" text-anchor="middle" class="small">configuraciones</text><text x="293" y="155" text-anchor="middle" class="small">Agentes rellenando formularios</text>`,
   data: `<g transform="translate(35 35)"><rect x="13" y="13" width="131" height="139" rx="12" fill="#B3C8FA"/><rect width="131" height="139" rx="12" fill="#fff" stroke="#A9BDE8" stroke-width="2"/><path d="M22 37h85m-85 21h85m-85 21h85m-85 21h85" stroke="#C4D2E9" stroke-width="3"/><path d="M49 26v85m28-85v85" stroke="#C4D2E9" stroke-width="3"/><text x="65" y="130" text-anchor="middle" class="label">Parquet</text></g><path d="M198 103h34m-10-8 10 8-10 8" class="arrow"/><g fill="#2563EB"><circle cx="264" cy="55" r="11"/><circle cx="300" cy="55" r="11"/><circle cx="336" cy="55" r="11"/><circle cx="372" cy="55" r="11"/><circle cx="282" cy="87" r="11"/><circle cx="318" cy="87" r="11"/><circle cx="354" cy="87" r="11"/></g><text x="321" y="135" text-anchor="middle" class="big">7 idiomas</text><text x="321" y="155" text-anchor="middle" class="small">Datos de India</text>`
 };
 function editorialCover(story, href, title, video) {
   const cover = el("a", "reader-visual edition-cover edition-" + story.style);
   cover.href = href;
   cover.setAttribute("aria-label", "Abrir explicación: " + title + ". " + story.caption + ": " + story.rows.map(([label,value])=>label+" "+value).join("; "));
   const art=el("div","edition-illustration");
   art.setAttribute("aria-hidden","true");
   // Todos los fragmentos anteriores son constantes de autoría propia; no interpolar datos del proveedor.
   art.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 220" preserveAspectRatio="xMidYMid meet"><style>.edition-illustration .big,.edition-illustration .number{font:750 23px system-ui,sans-serif;fill:#11243D}.edition-illustration .number{font-size:38px;fill:#1D4ED8}.edition-illustration .small{font:600 13px system-ui,sans-serif;fill:#35465C}.edition-illustration .label,.edition-illustration .white{font:700 14px system-ui,sans-serif;fill:#11243D}.edition-illustration .white{fill:#fff}.edition-illustration .code{font:700 13px ui-monospace,monospace;fill:#11243D}.edition-illustration .arrow{fill:none;stroke:#1D4ED8;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}</style>'+editorialArt[story.style]+'</svg>';
   cover.append(art,el("span","edition-caption",story.caption));
   if (video) cover.append(el("small","edition-video","▶ Video en la ficha"));
   return cover;
 }
 function visual(id,title,category,hasVideo,href,photo,credit){
   const revisionDate=new URL(href,document.baseURI).searchParams.get("fecha");
   if (Object.hasOwn(coverStories,id) && revisionDate==="2026-12-27") return editorialCover(coverStories[id],href,title,hasVideo);
   const [input,out,kind]=info(revisionDate&&revisionDate>"2026-12-27"?"":id,title,category);
   if(!imagePath(photo)){const known={"browsewright-20261227":["fuentes/browsewright.webp","Yuikij · interfaz documentada de Browsewright (MIT)"],"orso-0143-20261226":["fuentes/orso.webp","Blaise1030 · interfaz documentada de Orso (MIT)"]}[id];if(known)[photo,credit]=known;}
   const a=el("a","reader-visual reader-"+kind);a.href=href;a.setAttribute("aria-label","Abrir explicación: "+title);
   const figure=el("div","reader-diagram");figure.append(icon(kind));
   const labels=el("div","reader-visual-labels");
   labels.append(el("span",null,input),el("span","reader-arrow","→"),el("strong",null,out));
   figure.append(labels);a.append(figure);
   if(imagePath(photo)){
     const img=el("img","reader-frame");img.src=photo;img.loading="lazy";img.decoding="async";img.width=320;img.height=180;img.alt=credit||"Imagen de la fuente";
     a.classList.add("has-frame");a.insertBefore(img,figure);
     img.addEventListener("error",()=>{img.remove();a.classList.remove("has-frame");a.querySelector(".reader-visual-kicker").textContent="ESQUEMA EXPLICATIVO";},{once:true});
   }
   a.append(el("span","reader-visual-kicker",imagePath(photo)?"IMAGEN DE LA FUENTE":"ESQUEMA EXPLICATIVO"));
   if(hasVideo)a.append(el("span","reader-visual-video","▶ Hay vídeo en la ficha"));
   return a;
 }
 function href(type,id,date){return "ficha.html?tipo="+encodeURIComponent(type)+"&id="+encodeURIComponent(id)+(date?"&fecha="+encodeURIComponent(date):"");}
 window.SignalReader={visual,href,info};
 const translateBrand=()=>{const tagline=document.querySelector(".signal-name small,.signal-brand small");if(tagline){tagline.textContent="Lo nuevo en IA, explicado en español.";tagline.lang="es";}const title=document.querySelector(".signal-name>span,.signal-brand>span");if(title&&title.textContent.trim()==="SIGNAL INTELLIGENCE")title.textContent="TIMÓN FACE · INTELIGENCIA EN IA";};translateBrand();
})();
