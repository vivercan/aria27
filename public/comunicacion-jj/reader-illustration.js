/* Editorial concept art, independent for each note. No generic stock cover:
   the actual subject, action and objects from each headline determine the artwork.
   This is an illustration, never evidence or an imitation of a product UI. */
"use strict";
(() => {
 const clean=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const esc=s=>String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
 const hash=s=>[...s].reduce((v,c)=>Math.imul(v^c.charCodeAt(0),16777619)>>>0,2166136261);
 const themes=[
  [/factur|tarif|cobro|presupuesto|costo|gasto|precio|cotiza|cuota|consumo|sobreprecio/,"cost","Costos"],
  [/audio|dicta|voz|narraci|sonido|transcri|microfono|grabaci|locutor|musica|llamada/,"voice","Audio y voz"],
  [/subtitul|texto por palabra/,"caption","Subtítulos"],
  [/video|clip|escena|fotograma|encuadre|animacion|pelicula/,"film","Video"],
  [/imagen|foto|vestuario|dibujo|paleta|textura|portada|vector|sprite/,"image","Imagen y diseño"],
  [/gpu|memoria|hardware|chip|snapdragon|inferencia|mlx|pesos|modelo descargable/,"chip","Hardware"],
  [/3d|blender|shader|escaneo|medida de una pieza/,"cube","3D"],
  [/correo|buzon|imap|enviados|spam|suplantacion/,"mail","Correo"],
  [/reunion|agenda|cita|calendario|minuta|reserva/,"calendar","Agenda"],
  [/pdf|documento|adjunto|archivo|contrato|fuente|citas|rastrear/,"paper","Documentos"],
  [/tabla|hoja|csv|excel|catalogo|ventas|inventario|datos|sql|conteo|clasifica/,"table","Datos"],
  [/seguridad|firma|permiso|privaci|sensible|credencial|personal|audita|oculta|acceso/,"shield","Protección"],
  [/compar|evalua|benchmark|prueba|verifica|detecta|error|diferencia/,"compare","Verificación"],
  [/navegador|chrome|safari|pantalla|captura|escritorio|movil|android|windows|mac/,"browser","Interfaz"],
  [/nube|cloud|servidor|infraestructura|linux|paquete|instala|deploy/,"cloud","Infraestructura"],
  [/memoria|contexto|historial|cache|reanuda|retoma|pendiente|sesion|respaldo/,"archive","Continuidad"],
  [/repositorio|codigo|terminal|rama|python|programa|sdk|api|script/,"code","Desarrollo"],
  [/agente|automatiza|flujo|herramienta|mcp|skill|tarea|solicitud/,"robot","Agentes"],
  [/modelo|razonamiento|ia/,"brain","Modelos"],
  [/compr|producto|proveedor|tienda|amazon/,"box","Productos"],
  [/plan|version|revision|regla|proceso/,"check","Proceso"]
 ];
 const art={
  cost:'<rect x="9" y="18" width="118" height="105" rx="12" fill="#d3e1fa"/><rect x="21" y="29" width="94" height="28" rx="5" fill="#ffffff"/><path d="M27 69h82M27 81h65M27 93h52" stroke="#947a56" stroke-width="6" stroke-linecap="round"/><circle cx="113" cy="110" r="32" fill="#ecc56a" stroke="#f7e3a0" stroke-width="5"/><text x="113" y="122" text-anchor="middle" font-size="34" font-weight="800" fill="#81592c">$</text>',
  voice:'<rect x="44" y="12" width="49" height="87" rx="25" fill="#d2dded"/><path d="M31 68v13a37 37 0 0074 0V68M68 119v21M43 140h50" fill="none" stroke="#d6e1f4" stroke-width="8" stroke-linecap="round"/><path d="M53 34h31M53 46h31M53 58h31" stroke="#526686" stroke-width="5" stroke-linecap="round"/><path d="M11 43v36M119 35v53M131 51v19" stroke="#bafa39" stroke-width="5" stroke-linecap="round"/>',
  caption:'<rect x="10" y="20" width="130" height="93" rx="10" fill="#16253f" stroke="#b7d2ff" stroke-width="4"/><path d="M22 48l7 15 10-29 9 35 10-18 10 12 8-26 10 43 12-29 11 12 16-12" stroke="#bafa39" stroke-width="4" fill="none"/><rect x="30" y="87" width="89" height="13" rx="4" fill="#fff"/><path d="M39 93h24m5 0h40" stroke="#2f5071" stroke-width="3"/>',
  film:'<rect x="10" y="35" width="132" height="92" rx="9" fill="#223957" stroke="#89aacc" stroke-width="4"/><path d="M10 35L140 15l3 22L13 57z" fill="#e7efff"/><path d="M34 31l-10 23m42-28L54 49m44-29L85 44m44-29l-12 24" stroke="#14253b" stroke-width="9"/><path d="M59 69l39 19-39 19z" fill="#bafa39"/>',
  image:'<rect x="12" y="20" width="122" height="102" rx="9" fill="#e9eef9" stroke="#b8d1ec" stroke-width="4"/><circle cx="100" cy="45" r="14" fill="#f2ac58"/><path d="M17 111L50 63l27 28 20-15 31 35z" fill="#59a7bc"/><path d="M17 111L50 63l9 49z" fill="#2d6c8c"/><rect x="20" y="126" width="26" height="12" rx="4" fill="#f1bd52"/><rect x="49" y="126" width="26" height="12" rx="4" fill="#407bf0"/><rect x="78" y="126" width="26" height="12" rx="4" fill="#bafa39"/>',
  chip:'<rect x="22" y="22" width="107" height="107" rx="16" fill="#3f7b83" stroke="#b5d6c9" stroke-width="4"/><path d="M39 7v15M62 7v15M85 7v15M108 7v15M39 129v16M62 129v16M85 129v16M108 129v16M7 39h15M7 62h15M7 85h15M7 108h15M129 39h15M129 62h15M129 85h15M129 108h15" stroke="#c1d9c4" stroke-width="5" stroke-linecap="round"/><rect x="43" y="43" width="65" height="65" rx="9" fill="#142d3d" stroke="#bafa39" stroke-width="3"/><path d="M54 75h43M75 54v43" stroke="#79c9d8" stroke-width="4"/>',
  cube:'<path d="M75 6l62 35v71l-62 36L13 112V41z" fill="#244b84" stroke="#a1c6f6" stroke-width="3"/><path d="M13 41l62 36 62-36L75 6z" fill="#90b9ef"/><path d="M75 77v71l62-36V41z" fill="#3b70bc"/><path d="M75 6v71L13 112M75 77l62 35" fill="none" stroke="#bafa39" stroke-width="3" stroke-dasharray="6 5"/>',
  mail:'<rect x="8" y="34" width="134" height="90" rx="13" fill="#e9edf7"/><path d="M10 45l65 43 65-43M10 113l42-40M140 113l-42-40" stroke="#8b9db5" stroke-width="4" fill="none"/><circle cx="126" cy="33" r="23" fill="#bafa39"/><path d="M115 33l8 8 14-16" stroke="#20394e" stroke-width="5" fill="none" stroke-linecap="round"/>',
  calendar:'<rect x="14" y="17" width="122" height="116" rx="11" fill="#f7fbff"/><path d="M14 29a12 12 0 0112-12h98a12 12 0 0112 12v22H14z" fill="#4b73c8"/><path d="M43 9v26M106 9v26" stroke="#b8cae2" stroke-width="7" stroke-linecap="round"/><g fill="#a4b5cd"><rect x="29" y="64" width="19" height="16" rx="4"/><rect x="65" y="64" width="19" height="16" rx="4"/><rect x="101" y="64" width="19" height="16" rx="4"/><rect x="29" y="97" width="19" height="16" rx="4"/><rect x="101" y="97" width="19" height="16" rx="4"/></g><rect x="64" y="93" width="22" height="22" rx="6" fill="#bafa39"/><path d="M69 104l5 5 8-10" fill="none" stroke="#253955" stroke-width="3"/>',
  paper:'<path d="M30 9h70l31 31v97H30z" fill="#c4d2e4"/><path d="M19 18h70l30 30v94H19z" fill="#f2f6fa"/><path d="M89 18v30h30" fill="#aec6e8"/><path d="M33 65h69M33 80h56M33 95h69M33 110h45" stroke="#89a0bc" stroke-width="5" stroke-linecap="round"/><rect x="31" y="81" width="69" height="14" rx="4" fill="#bafa39" opacity=".7"/>',
  table:'<rect x="8" y="20" width="134" height="113" rx="10" fill="#eff7f6"/><rect x="8" y="20" width="134" height="26" rx="10" fill="#287c6f"/><path d="M11 66h128M11 88h128M11 109h128M52 46v84M96 46v84" stroke="#9cbfbc" stroke-width="2"/><rect x="54" y="69" width="40" height="17" rx="3" fill="#bafa39"/><path d="M20 55h23M62 55h25M107 55h22M20 76h23M20 98h23M60 98h28M107 98h20M20 119h23M62 119h25" stroke="#56847f" stroke-width="4" stroke-linecap="round"/>',
  shield:'<path d="M75 5l57 25v46c0 35-24 57-57 69-33-12-57-34-57-69V30z" fill="#4a72ac" stroke="#c4d6f5" stroke-width="5"/><path d="M75 19l43 18v38c0 27-19 44-43 56-24-12-43-29-43-56V37z" fill="#162e55"/><rect x="49" y="67" width="52" height="44" rx="9" fill="#bafa39"/><path d="M60 67V53a15 15 0 0130 0v14" stroke="#edf3f8" fill="none" stroke-width="7"/><circle cx="75" cy="86" r="6" fill="#203551"/><path d="M75 90v9" stroke="#203551" stroke-width="5"/>',
  compare:'<rect x="8" y="18" width="76" height="109" rx="8" fill="#f3f8fa"/><rect x="65" y="30" width="76" height="109" rx="8" fill="#d9e6f5"/><path d="M21 44h47M21 62h35M21 80h33M77 53h48M77 70h46M77 87h36M77 104h40" stroke="#8fa8c5" stroke-width="5" stroke-linecap="round"/><circle cx="67" cy="88" r="28" fill="#b0d8ec" fill-opacity=".38" stroke="#bafa39" stroke-width="6"/><path d="M87 110l23 23" stroke="#bafa39" stroke-width="9" stroke-linecap="round"/>',
  browser:'<rect x="5" y="14" width="140" height="105" rx="9" fill="#dbe6f7" stroke="#92afd5" stroke-width="4"/><rect x="5" y="14" width="140" height="23" rx="7" fill="#2f4d78"/><circle cx="16" cy="25" r="3" fill="#f2ad74"/><circle cx="27" cy="25" r="3" fill="#bafa39"/><rect x="19" y="48" width="50" height="55" rx="5" fill="#98b5d8"/><rect x="76" y="48" width="55" height="22" rx="5" fill="#fff"/><rect x="76" y="77" width="55" height="26" rx="5" fill="#fff"/><path d="M74 119v19m-30 0h61" stroke="#b5c9e2" stroke-width="6" stroke-linecap="round"/>',
  cloud:'<path d="M32 96h83a25 25 0 000-50 36 36 0 00-68-11 31 31 0 00-15 61z" fill="#d6e7fc" stroke="#a6c4ef" stroke-width="4"/><path d="M75 57v60m-15-15l15 15 15-15" stroke="#4c82d5" stroke-width="7" fill="none" stroke-linecap="round"/><rect x="35" y="119" width="80" height="20" rx="5" fill="#5976a9"/><circle cx="103" cy="129" r="4" fill="#bafa39"/>',
  archive:'<rect x="14" y="26" width="120" height="103" rx="13" fill="#99b1ce"/><rect x="22" y="37" width="104" height="39" rx="6" fill="#dce7f5"/><rect x="22" y="82" width="104" height="38" rx="6" fill="#e9f0fa"/><rect x="60" y="49" width="30" height="7" rx="3" fill="#55779e"/><rect x="60" y="94" width="30" height="7" rx="3" fill="#55779e"/><path d="M117 18h22v23" fill="none" stroke="#bafa39" stroke-width="6"/><path d="M137 20a33 33 0 00-44 4" fill="none" stroke="#bafa39" stroke-width="6" stroke-linecap="round"/>',
  code:'<rect x="7" y="22" width="136" height="107" rx="11" fill="#182943" stroke="#7397bf" stroke-width="4"/><path d="M7 41h136" stroke="#41648b" stroke-width="3"/><circle cx="18" cy="32" r="3" fill="#f2a46a"/><circle cx="28" cy="32" r="3" fill="#bafa39"/><path d="M47 64L26 83l21 19m55-38l22 19-22 19M84 57L66 108" fill="none" stroke="#bafa39" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  robot:'<path d="M74 11v19" stroke="#c8d8e7" stroke-width="7" stroke-linecap="round"/><circle cx="74" cy="10" r="8" fill="#bafa39"/><rect x="19" y="34" width="112" height="80" rx="29" fill="#d7e3f5" stroke="#83a2c9" stroke-width="3"/><rect x="32" y="48" width="86" height="52" rx="21" fill="#152b46"/><ellipse cx="55" cy="73" rx="8" ry="11" fill="#bafa39"/><ellipse cx="95" cy="73" rx="8" ry="11" fill="#bafa39"/><path d="M66 89q9 8 18 0" stroke="#e1f3ff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M19 63H9v27h10m112-27h10v27h-10" fill="#9fb5d3"/><rect x="44" y="119" width="62" height="21" rx="10" fill="#6689bc"/>',
  brain:'<path d="M76 22C58-1 26 14 26 37 5 39 8 75 23 85c-8 25 19 47 41 35 4 16 20 20 28 3 29 8 48-17 35-36 20-17 12-43-7-47C121 15 89 7 76 22z" fill="#6188c7" stroke="#b5caff" stroke-width="4"/><path d="M76 24v103M38 36q30 4 27 29M24 85q24-14 42 3M91 45q25-16 32 4M89 100q16-20 38-13" fill="none" stroke="#bafa39" stroke-width="4" stroke-linecap="round"/><g fill="#f1e5a2"><circle cx="65" cy="65" r="5"/><circle cx="66" cy="88" r="5"/><circle cx="91" cy="45" r="5"/><circle cx="89" cy="100" r="5"/></g>',
  box:'<path d="M75 14L140 49v65l-65 35L10 114V49z" fill="#d4ad76" stroke="#edd3a1" stroke-width="3"/><path d="M10 49l65 35 65-35-65-35z" fill="#e9ca91"/><path d="M75 84v65l65-35V49z" fill="#b18b5e"/><path d="M42 31l66 36v31l-20 11V78L22 42z" fill="#f1e2b8"/><rect x="22" y="97" width="35" height="21" rx="3" fill="#f6edd8"/>',
  check:'<rect x="19" y="17" width="112" height="123" rx="11" fill="#c3d3eb"/><rect x="29" y="28" width="92" height="102" rx="6" fill="#f3f7fb"/><rect x="54" y="10" width="42" height="22" rx="7" fill="#5679a6"/><path d="M41 56l7 7 10-14M41 80l7 7 10-14M41 104l7 7 10-14" stroke="#2f987b" fill="none" stroke-width="5"/><path d="M68 56h38M68 80h33M68 104h38" stroke="#8ea8c8" stroke-width="5" stroke-linecap="round"/>'
 };
 const palettes=[["#071a3b","#1042b5","#bdff30"],["#1039bf","#051e44","#f6faff"],["#142445","#315584","#cbff3e"],["#061839","#164990","#b4e7ff"],["#102650","#183cb3","#eff7ff"]];
 const splitTitle=s=>{const w=String(s).split(/\s+/);let lines=[],line="";for(const word of w){if((line+" "+word).trim().length>27&&line){lines.push(line);line=word}else line=(line+" "+word).trim()}if(line)lines.push(line);return lines.slice(0,3).map((x,i)=>i===2&&lines.length>3?x+"…":x)};
 const examples={
 'hallmark':['Dirección de arte','Aa','10 → 0 fallas','Dos muestras de control','type'],
 'impeccable':['Revisión de interfaz','01','Contraste','Legibilidad y ritmo','compare'],
 'taste-skill':['Composición','2:1','Portada + columna','Jerarquía editorial','layout'],
 'web-design-guidelines':['Navegación','Tab','Foco visible','Recorrido de teclado','check'],
 'design-md':['Sistema visual','Aa','Color y escala','Guía para la interfaz','image'],
 'enhance-prompt':['Instrucciones','→','De idea a guía','Objetivo, estilo y límites','paper'],
 'extract-design-md':['Extracción','15/15','Pruebas de Stitch','Suite oficial del proyecto','check'],
 'react-components':['Componentes','</>','Vista → React','Divide por función','code'],
 'frontend-design':['Tipografía','Rr','Ritmo editorial','Títulos, texto y escala','type'],
 'huggingface-gradio':['Interfaz de prueba','Py','Entrada → Salida','Demostración en Python','browser'],
 'ui-ux-pro-max':['Guía de estilo','RGB','Paleta y fuente','Un sistema para la web','layout'],
 'design-taste':['Control visual','HEX','Color incorrecto','Detectado en la muestra','image'],
 'accessibility':['Accesibilidad','4.5:1','Texto normal','Contraste mínimo','type'],
 'core-web-vitals':['Experiencia','LCP','Carga principal','Medir contenido visible','browser'],
 'performance':['Rendimiento','KB','Peso de página','Reducir transferencias','cloud'],
 'seo':['Buscadores','H1','Título de página','Rastreo y metadatos','paper'],
 'web-quality-audit':['Calidad web','✓','Revisar y medir','De hallazgo a corrección','compare'],
 'best-practices':['Revisión técnica','TLS','Conexión segura','Buenas prácticas web','shield'],
 'frontend-app-builder':['Construcción','UI','De texto a vista','Diseña una aplicación','layout'],
 'frontend-testing-debugging':['Prueba de pantalla','390','Ancho en píxeles','Reproducir un error','browser'],
 'ideate':['Producto','A/B','Explorar opciones','Dos caminos para una tarea','brain'],
 'audit':['Auditoría de UX','03','¿Dónde se atora?','Paso, fricción y causa','compare']
 };
 function sample(data,title){
 const [label,big,main,sub,kind]=data;
 const detail={
 'RGB':'<rect width="222" height="40" fill="#c7ff42"/><rect y="50" width="222" height="40" fill="#071d48"/><rect y="100" width="222" height="40" fill="white"/>',
 'Aa':'<path d="M0 12H230M0 136H230" stroke="#bdff36" stroke-width="3"/>',
 '4.5:1':'<circle fill="white" cx="112" cy="78" r="84"/><path d="M112 -6a84 84 0 010 168Z" fill="#08152c"/>',
 '01':'<path d="M0 0H110V145H0Z" fill="#fff"/><path d="M120 0H230V145H120Z" fill="#071a40"/>',
 '03':'<path d="M0 75H220" stroke="#fff" stroke-width="6"/><circle cx="20" cy="75" r="18" fill="#fff"/><circle cx="108" cy="75" r="18" fill="#fff"/><circle cx="202" cy="75" r="25" fill="#c4ff41"/>',
 'UI':'<rect x="48" y="-30" width="126" height="205" rx="13" fill="#fff"/><path d="M61 0H160V67H61Z" fill="#163eb5"/><path d="M61 88H160M61 105H129" stroke="#112851" stroke-width="7"/><rect x="61" y="124" width="99" height="27" rx="5" fill="#bafa39"/>',
 'Tab':'<rect x="14" y="36" width="198" height="75" rx="8" stroke="#bcff40" stroke-width="5" fill="#071d48"/><path d="M48 74H151L128 52M151 74L128 97M173 52V97" fill="none" stroke="white" stroke-width="7"/>',
 'HEX':'<circle cx="78" cy="41" r="55" fill="#c1fb3a"/><circle cx="137" cy="103" r="55" fill="#051d41"/><circle cx="177" cy="23" r="31" fill="#fff"/>',
 'H1':'<rect width="227" height="145" fill="white"/><path d="M20 35H190" stroke="#0e3062" stroke-width="16"/><path d="M20 70H205M20 90H188M20 110H148" stroke="#3457bc" stroke-width="7"/>',
 'LCP':'<path d="M22 125A96 96 0 0 1 214 125" stroke="#fff" stroke-width="23" fill="none"/><path d="M118 125L174 32" stroke="#baff35" stroke-width="12"/>',
 '390':'<rect x="67" y="-23" width="110" height="195" rx="12" stroke="white" stroke-width="7" fill="#071e40"/><path d="M10 72H232M24 57L10 72L24 87M218 57L232 72L218 87" stroke="#bcff39" stroke-width="7" fill="none"/>'
 }[big];
 const motif=(detail&&!(big==="Aa"&&kind!=="type"))?detail+(big==="Aa"&&kind==="type"?'<text x="0" y="127" fill="white" font-family="Georgia" font-size="147">Aa</text>':''):kind==="layout"?'<rect x="0" y="0" width="154" height="98" fill="#fff"/><rect x="165" width="76" height="98" fill="#bcfc36"/><path d="M0 117H241M0 133H210" stroke="white" stroke-width="6"/>':kind==="type"?'<text x="0" y="130" fill="white" font-family="Georgia" font-weight="bold" font-size="166">'+esc(big)+'</text>':'<g transform="translate(58 -10) scale(1.25)">'+art[kind]+'</g>';
 return '<svg viewBox="0 0 640 284" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(title)+'"><rect width="640" height="284" fill="#071f48"/><path d="M334 0H640V284H395Z" fill="#1245bd"/><g transform="translate(365 65)">'+motif+'</g><g font-family="Segoe UI,Arial" font-weight="700"><text x="26" y="50" fill="#c4ff41" font-size="23">'+esc(label.toUpperCase())+'</text><text x="24" y="148" font-size="'+(big.length>3?64:85)+'" fill="white">'+esc(big)+'</text><text x="26" y="208" font-size="30" fill="white">'+esc(main)+'</text><text x="26" y="247" font-size="23" fill="#d5e6ff">'+esc(sub)+'</text></g></svg>';
 }
 const journeys={"local-rag":["archive","paper","Tus fuentes","Busca en ellas"],"ravens":["robot","check","Decisiones","Otro asistente"],"spec":[],"xlsx":[],"findchats":[],"n8n-werk":[],"spamml":["mail","shield","Correo","Alerta de spam"],"trama":["code","check","Plan de código","Revisa pasos"],"rowsurf":["table","brain","Hoja de datos","IA por columna"],"opencode":["code","archive","Tu revisión","Diálogo íntegro"],"noyce":["browser","code","Una ventana","Varios agentes"],"lmsafe":["cloud","archive","Modelo remoto","Copia local"],"cohere-transcribe":["voice","caption","Tu llamada","Texto y tiempos"],"openai-python-multimedia":["film","code","Audio y video","Análisis Python"],"gemini-plugins-negocios":["cube","box","Aplicaciones","Un solo paquete"],"langchain-busqueda-herramientas":["brain","table","Tu petición","Elige la función"],"skill-creator":["check","compare","Crea un skill","Ponlo a prueba"],"freehand":["paper","code","Objetivo breve","Ver el avance"],"playwright":["browser","compare","Abre la página","Revisa el flujo"],"skills":["box","robot","Instala un skill","Dáselo al agente"],"notebook":["paper","brain","Tus documentos","Pregúntales"],"agents":["robot","archive","Cada acción","Queda registrada"],"flows":["browser","robot","Tus aplicaciones","Flujo automático"],"chatporteur":["voice","image","Dicta la duda","Sobre tu foto"],"patchbay":["code","browser","Sesiones locales","Un solo panel"]};
 function diagram(d,title){
 const [left,right,a,b]=d;
 const header='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 284" role="img" aria-label="'+esc(title)+'. '+esc(a)+' → '+esc(b)+'"><rect width="640" height="284" fill="#092347"/>';
 return header+'<path fill="#1243ac" d="M330 0H640V284H269z"/><g transform="translate(82 30)">'+art[left]+'</g><g transform="translate(408 30)">'+art[right]+'</g><path d="M255 112h109m-27-25 27 25-27 25" stroke="#bbff34" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/><g font-family="Segoe UI,Arial" font-weight="700" fill="white" text-anchor="middle" font-size="26"><text x="148" y="209">'+esc(a)+'</text><text x="477" y="209">'+esc(b)+'</text></g></svg>';
 }
 function resultArt(id,title){
 const panel='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 284" role="img" aria-label="'+esc(title)+'"><rect width="640" height="284" fill="#092347"/><g font-family="Segoe UI, Arial" font-weight="700" font-size="32">';
 if(id==='xlsx')return panel+'<rect x="58" y="28" width="524" height="206" rx="14" fill="white"/><path d="M58 94h524M58 163h524M324 28v206" stroke="#88a4cd" stroke-width="4"/><g fill="#092347"><text x="82" y="74">Tarifa</text><text x="356" y="74">Diferencia</text><text x="82" y="142">$8,500</text><text x="82" y="211">$8,900</text><text x="356" y="142">Base</text></g><rect x="330" y="167" width="247" height="63" fill="#baff33"/><text x="356" y="211" fill="#092347">+ $400</text></g></svg>';
 if(id==='spec')return panel+'<g fill="#fff"><text x="46" y="68">1　Define el objetivo</text><text x="102" y="143">2　Escribe el plan</text><text x="166" y="218" fill="#bdff36">3　Asigna tareas</text></g><path d="M56 89v40h26m39 34v42h25" fill="none" stroke="#759eff" stroke-width="8"/></g></svg>';
 if(id==='findchats')return panel+'<rect x="40" y="34" width="410" height="78" rx="20" fill="#fff"/><text x="66" y="83" fill="#092347">Busca en tus chats</text><path d="M110 135h478v79H159l-49 24z" fill="#1b4abd"/><rect x="243" y="150" width="150" height="48" rx="5" fill="#bbff34"/><text x="140" y="186" fill="#fff">Envío <tspan fill="#092347"> urgente</tspan> a Laredo</text></g></svg>';
 if(id==='n8n-werk')return panel+'<rect x="40" y="40" width="325" height="176" rx="18" fill="white"/><path d="M64 76h226M64 112h147" stroke="#7ba5ef" stroke-width="16"/><rect x="215" y="149" width="131" height="50" rx="7" fill="#1843c4"/><text x="232" y="185" fill="white">Enviar</text><path d="M371 182l89-66h-24m24 0v28" stroke="#bbff34" stroke-width="7" fill="none"/><text x="390" y="68" fill="white">Muévelo</text><text x="432" y="103" fill="white">arriba</text></g></svg>';
 if(id==='local-rag')return panel+'<g transform="translate(30 38)">'+art.archive+'</g><rect x="191" y="42" width="414" height="64" rx="32" fill="white"/><circle cx="230" cy="71" r="14" fill="none" stroke="#123fb0" stroke-width="6"/><path d="M240 82l16 14" stroke="#123fb0" stroke-width="6"/><text x="272" y="85" fill="#092347">¿Qué es RAG?</text><text x="200" y="159" fill="#bbff34">En tu biblioteca</text><text x="200" y="207" fill="white">2 blogs · 1 video</text></g></svg>';
 if(id==='ravens')return panel+'<rect x="46" y="38" width="240" height="176" rx="12" fill="#174cc4"/><rect x="354" y="38" width="240" height="176" rx="12" fill="white"/><text x="75" y="91" fill="white">Agente A</text><text x="385" y="91" fill="#092347">Agente B</text><path d="M80 135h135m-135 34h88M385 135h136m-136 34h105" stroke="#8fb7ff" stroke-width="14"/><path d="M244 145h129m-35-34 35 34-35 34" fill="none" stroke="#bcff33" stroke-width="14"/><rect x="280" y="187" width="285" height="60" rx="8" fill="#bcff33"/><text x="300" y="228" fill="#092347">Retoma el plan</text></g></svg>';
 }
 function svg(key,title,company){
  const id=key.split(":")[1];if(key.startsWith("herramienta:")&&journeys[id])return resultArt(id,title)||diagram(journeys[id],title);

  const demo=examples[key.replace(/^skill:/,"")];if(key.startsWith("skill:")&&demo)return sample(demo,title);
  const n=clean(title), hits=themes.filter(([r])=>r.test(n)), [_,kind,topic]=hits[0]||themes[17];
  const second=hits.find(h=>h[1]!==kind)||themes.find(h=>h[1]===(kind==="robot"?"check":"robot"));
  const h=hash(key+"|"+title),[bg,mid,accent]=palettes[h%palettes.length],flip=(h>>>3)&1,layout=(h>>>4)%3;
  const brand=String(company||title.split(/\s+/).slice(0,2).join(" ")).slice(0,34);
  const lx=flip?332:30, x1=(flip?32:340)+(title.length%23)-11, x2=(flip?160:470)+(brand.length%16)-8;
  const y1=(layout===0?66:layout===1?85:45)+hits.length*2, y2=(layout===0?112:layout===1?55:130)-title.split(" ").length%17;
  const lines=splitTitle(title.split(" · ")[0]);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 284" role="img" aria-label="'+esc(title)+'"><defs><linearGradient id="b'+h+'" x2="1" y2="1"><stop stop-color="'+bg+'"/><stop offset="1" stop-color="'+mid+'"/></linearGradient><filter id="s'+h+'" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="8" stdDeviation="7" flood-opacity=".38"/></filter></defs><rect width="640" height="284" fill="url(#b'+h+')"/><circle cx="'+(flip?112:530)+'" cy="110" r="144" fill="#ffffff" opacity=".06"/><path d="M0 245Q160 203 320 245T640 245V284H0" fill="#081528" opacity=".22"/><path d="M'+(x1+70)+' '+(y1+76)+'L'+(x2+42)+' '+(y2+40)+'" stroke="'+accent+'" stroke-width="3" stroke-dasharray="5 8" opacity=".85"/><ellipse cx="'+(x1+70)+'" cy="'+(y1+150)+'" rx="73" ry="10" fill="#000" opacity=".18"/><ellipse cx="'+(x2+40)+'" cy="'+(y2+91)+'" rx="45" ry="7" fill="#000" opacity=".18"/><g transform="translate('+x1+' '+y1+') scale(1.04)" filter="url(#s'+h+')">'+art[kind]+'</g><g transform="translate('+x2+' '+y2+') scale(.66)" filter="url(#s'+h+')">'+art[second[1]]+'</g><g font-family="Inter,Arial,sans-serif"><rect x="'+lx+'" y="38" width="24" height="4" rx="2" fill="'+accent+'"/><text x="'+lx+'" y="60" font-size="13" font-weight="700" letter-spacing="1.2" fill="'+accent+'">'+esc(topic.toUpperCase())+'</text><text x="'+lx+'" y="86" fill="#e1eafd" font-size="15" font-weight="600">'+esc(brand)+'</text>'+lines.map((s,i)=>'<text x="'+lx+'" y="'+(118+25*i)+'" fill="white" font-size="21" font-weight="700">'+esc(s)+'</text>').join("")+'<text x="'+lx+'" y="233" font-size="15" fill="#cfdbec">Ilustración editorial</text></g></svg>';
 }
 window.TimonIllustration=svg;
})();
