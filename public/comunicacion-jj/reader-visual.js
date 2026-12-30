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
 // Imágenes editoriales ilustrativas, no capturas ni resultados de pruebas.
 const coverCaptions={stock:"Ejemplo ficticio · 4 unidades",draft:"Ejemplo Git · 8,500 → 8,900",memory:"Modelo + caché + otros consumos",redact:"Ejemplo de ocultación",bench:"81 ejecuciones · 21 configuraciones",data:"Datos Parquet · siete idiomas"};
 function editorialCover(story, href, title, video) {
   const cover=el("a","reader-visual edition-cover editorial-photo edition-"+story.style);
   cover.href=href;
   cover.setAttribute("aria-label","Abrir explicación: "+title+". Ilustración editorial. "+story.caption+": "+story.rows.map(([label,value])=>label+" "+value).join("; "));
   const art=el("div","editorial-image");art.setAttribute("aria-hidden","true");
   cover.append(art,el("span","editorial-caption",coverCaptions[story.style]||story.caption),el("span","editorial-label","Ilustración editorial"));
   if(video)cover.append(el("small","edition-video","▶ Video en la ficha"));
   return cover;
 }
 function visual(id,title,category,hasVideo,href,photo,credit){
   const revisionDate=new URL(href,document.baseURI).searchParams.get("fecha");
   if (Object.hasOwn(coverStories,id) && revisionDate==="2026-12-27") return editorialCover(coverStories[id],href,title,hasVideo);
   const [input,out,kind]=info(revisionDate&&revisionDate>"2026-12-27"?"":id,title,category);
   if(!imagePath(photo)){const known={"browsewright-20261227":["fuentes/browsewright.webp","Yuikij · interfaz documentada de Browsewright (MIT)"],"orso-0143-20261226":["fuentes/orso.webp","Blaise1030 · interfaz documentada de Orso (MIT)"]}[id];if(known)[photo,credit]=known;}
   const a=el("a","reader-visual editorial-photo editorial-topic reader-"+kind);a.href=href;a.setAttribute("aria-label","Abrir explicación: "+title);
   const art=el("div","editorial-image");art.setAttribute("aria-hidden","true");a.append(art);
   const figure=el("div","reader-diagram");figure.append(icon(kind));
   const labels=el("div","reader-visual-labels");
   labels.append(el("span",null,input),el("span","reader-arrow","→"),el("strong",null,out));
   figure.append(labels);a.append(figure);
   if(imagePath(photo)){
     const img=el("img","reader-frame");img.src=photo;img.loading="lazy";img.decoding="async";img.width=320;img.height=180;img.alt=credit||"Imagen de la fuente";
     a.classList.add("has-frame");a.insertBefore(img,figure);
     img.addEventListener("error",()=>{img.remove();a.classList.remove("has-frame");a.querySelector(".reader-visual-kicker").textContent="ILUSTRACIÓN EDITORIAL";},{once:true});
   }
   a.append(el("span","reader-visual-kicker",imagePath(photo)?"IMAGEN DE LA FUENTE":"ILUSTRACIÓN EDITORIAL"));
   if(hasVideo)a.append(el("span","reader-visual-video","▶ Hay vídeo en la ficha"));
   return a;
 }
 function href(type,id,date){return "ficha.html?tipo="+encodeURIComponent(type)+"&id="+encodeURIComponent(id)+(date?"&fecha="+encodeURIComponent(date):"");}
 window.SignalReader={visual,href,info};
 const translateBrand=()=>{const tagline=document.querySelector(".signal-name small,.signal-brand small");if(tagline){tagline.textContent="Lo nuevo en IA, explicado en español.";tagline.lang="es";}const title=document.querySelector(".signal-name>span,.signal-brand>span");if(title&&title.textContent.trim()==="SIGNAL INTELLIGENCE")title.textContent="TIMÓN FACE · INTELIGENCIA EN IA";};translateBrand();
})();
