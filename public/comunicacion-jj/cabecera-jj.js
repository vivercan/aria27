// Las reseñas siguen viviendo en compartir.js. También se pueden compartir como enlaces directos.
(() => {
  "use strict";
  const header = document.querySelector("body > header");
  const brand = header?.querySelector(".timon-brand, .brand");
  if (!brand || document.getElementById("jj-mast")) return;
  const base = "/comunicacion-jj";
  const guide = document.getElementById("jj-guide");
  const discover = document.getElementById("jj-discover");
  const actions = document.getElementById("jj-actions") || document.createElement("div");
  const mast = document.createElement("div");
  mast.id = "jj-mast";
  const shortcuts = document.createElement("div");
  shortcuts.id = "jj-shortcuts";
  shortcuts.setAttribute("role", "navigation");
  shortcuts.setAttribute("aria-label", "Guías por asistente de IA");
  const link = (href, label) => {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = label;
    return a;
  };
  const platforms = [
    ["chatgpt","ChatGPT"], ["gemini","Gemini"], ["claude","Claude"],
    ["deepseek","DeepSeek"], ["perplexity","Perplexity"], ["copilot","Copilot 365","Microsoft 365 Copilot"],
    ["notebooklm","Notebook","Gemini Notebook"],
    ["mistral","Mistral Vibe"], ["firefly","Firefly","Adobe Firefly"],
    ["grok","Grok"], ["meta","Meta AI"], ["elevenlabs","ElevenLabs"], ["gamma","Gamma"]
  ];
  // Derivar selecciones de la guía activa por logo, sin depender del orden editorial.
  const entries = new Map(platforms.map(([id, short, name]) => [id, {short, name: name || short}]));
  const choices = new Map();
  for (const button of guide?.querySelectorAll("#jj-ais button") || []) {
    const id = button.querySelector("img")?.src.split("/").pop().split(".")[0];
    if (!id || id === "huggingface" || !/^[a-z0-9-]+$/.test(id)) continue;
    const name = button.querySelector("span")?.firstChild?.textContent || id;
    if (!entries.has(id)) entries.set(id, {short: name, name});
    choices.set(id, button);
  }
  for (const [id, {short, name}] of entries) {
    const a = link(base + "?guia=" + id, "");
    a.setAttribute("aria-label", "Guía de " + name);
    a.title = "Guía de " + name;
    const image = new Image(26, 26);
    image.src = base + "/guia-ia/" + id + ".svg";
    image.alt = "";
    const label = document.createElement("span");
    label.textContent = short;
    a.append(image, label);
    shortcuts.append(a);
    if (discover && choices.has(id)) {
      a.setAttribute("aria-haspopup", "dialog");
      a.addEventListener("click", event => {
        if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.button !== 0) return;
        event.preventDefault();
        discover.click();
        choices.get(id).click();
        guide.scrollTop = 0;
      });
    }
  }
  actions.classList.add("jj-mast-actions");
  if (discover) {
    discover.textContent = "Guía de IA";
    const directory = link(base + "/directorio.html", "Directorio");
    directory.title = "Directorio de herramientas y prácticas";
    actions.append(directory);
  } else {
    header.classList.add("jj-practice-head");
    actions.append(link(base + "/lectura.html", "Lectura diaria"), link(base + "?guia=chatgpt", "Guía de IA"));
    const practice = header.querySelector('a[href="directorio.html#guias"]');
    if (practice) practice.textContent = "Prácticas";
  }
  header.prepend(mast);
  mast.append(brand, shortcuts, actions);
})();

// En teléfono se reutilizan los enlaces y el cuadro de compartir de la revista.
(() => {
  const mast=document.getElementById("jj-mast");
  if(!mast || document.getElementById("jj-phone-nav"))return;
  const header=mast.parentElement;
  const base="/comunicacion-jj";
  const path=location.pathname.split("/").pop().replace(".html","");
  const here=path==="ficha"?({noticia:"noticias",herramienta:"herramientas",revision:"index"}[new URLSearchParams(location.search).get("tipo")]):path==="comunicacion-jj"||!path?"index":path;
  const phone=matchMedia("(max-width: 700px)");
  const routes=[["index","Inicio"],["noticias","Noticias"],["herramientas","Catálogo"],["skills","Skills"]];
  const paths=[
    "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
    "M5 4h16v15a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8h2m0-4v14m4-9h8m-8 4h8m-8 4h5",
    "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
    "M4 6h16M4 12h16M4 18h16",
    "M9 11l7-4M9 13l7 4M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0"
  ];
  function icon(i){
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),line=document.createElementNS(ns,"path");
    for(const [k,v] of Object.entries({viewBox:"0 0 24 24",width:22,height:22,fill:"none",stroke:"currentColor","stroke-width":1.9,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"}))svg.setAttribute(k,v);
    line.setAttribute("d",paths[i]);svg.append(line);return svg;
  }
  function control(label,page){
    const el=document.createElement(page?"a":"button");
    if(page)el.href=page==="index"?base:base+"/"+page.replace("#",".html#")+(page.includes("#")?"":".html");
    else el.type="button";
    el.textContent=label;
    if(page&&page===here)el.setAttribute("aria-current","page");
    return el;
  }
  // El primer destino ya es la portada. Hacer explícita su función.
  const nav = document.querySelector("nav.reader-jumps") || header.querySelector("nav.timon-subnav, nav");
  if (nav) {
    let home = Array.from(nav.querySelectorAll("a")).find(a => a.getAttribute("href")===base && !a.matches(".brand,.timon-brand"));
    if (!home) {
      home = control("Inicio","index");
      nav.prepend(home);
    }
    home.href = base;
    home.id = "jj-home";
    home.title = "Inicio de Timón Face · Herramientas de IA";
    home.replaceChildren(icon(0), "Inicio");
  }
  const dock=document.createElement("nav");
  dock.id="jj-phone-nav";dock.setAttribute("aria-label","Navegación principal");
  routes.forEach(([page,label],i)=>{const a=control(label,page);a.prepend(icon(i));dock.append(a)});
  const more=control("Más");more.prepend(icon(4));dock.append(more);
  const menu=document.createElement("dialog");menu.id="jj-phone-menu";menu.setAttribute("aria-labelledby","jj-phone-heading");
  more.setAttribute("aria-haspopup","dialog");more.setAttribute("aria-controls",menu.id);
  const title=document.createElement("h2");title.id="jj-phone-heading";title.textContent="Más de TIMÓN FACE";
  const close=control("Cerrar ×");close.autofocus=true;close.onclick=()=>menu.close();
  const line=document.createElement("div");line.append(title,close);menu.append(line);
  for(const [page,label] of [["lectura","Lectura diaria"],["curso","Aprender"],["archivo","Archivo"],["directorio","Directorio"],["tops","Top 3 por tarea"],["directorio#guias","Guías prácticas"],["directorio#costos","Costos y planes"]]){
    const a=control(label,page);menu.append(a);
    if(page===here||here?.startsWith("guia-"))more.classList.add("current");
  }
  more.onclick=()=>{menu.showModal();menu.scrollTop=0};
  menu.addEventListener("click",e=>{if(e.target.closest("a"))menu.close()});
  const share=header.querySelector("[data-jj-share]"),wa=header.querySelector('a[href^="https://wa.me/"]');
  const tools=document.createElement("div");tools.id="jj-phone-tools";
  const guide=control("Guía IA"),open=document.getElementById("jj-discover");
  if(open){guide.setAttribute("aria-haspopup","dialog");guide.onclick=()=>open.click()}
  else guide.onclick=()=>location.assign(base+"?guia=chatgpt");
  tools.append(guide);
  if(share||wa){
    const send=share?control("Compartir"):wa.cloneNode(false);
    send.setAttribute("aria-label",share?"Compartir":"Compartir por WhatsApp");
    if(share)send.onclick=()=>share.click();
    send.replaceChildren(icon(5));tools.append(send);
  }
  mast.append(tools);
  document.body.append(dock,menu);
  header.classList.add("jj-phone-head");
  const desktopNav=[...document.querySelectorAll("nav.reader-jumps,header nav.timon-subnav,header>.top,header>.signal-shell")];
  const sync=()=>{
    if(!phone.matches&&menu.open)menu.close();
    for(const el of desktopNav){
      if(phone.matches)el.style.setProperty("display","none","important");
      else el.style.removeProperty("display");
    }
  };
  sync();
  phone.addEventListener("change",sync);
  // Guardar el filtro en la entrada actual del historial, sin añadir la consulta a la URL compartida.
  const fields={noticias:["news-query"],herramientas:["buscar"],archivo:["mes","editor","consulta"],directorio:["cat","lic","ram","orden","q"],lectura:["day","query"]}[path];
  if(fields){
    const find=id=>document.getElementById(id);
    addEventListener("pagehide",()=>{
      if(!phone.matches)return;
      const values=fields.map(id=>find(id)?.value);
      const view=document.querySelector("#hallazgos [data-view][aria-pressed=true]")?.dataset.view;
      history.replaceState({...history.state,phoneFilters:{values,view,y:scrollY}},"");
    });
    addEventListener("pageshow",e=>{
      const saved=history.state?.phoneFilters;
      if(!phone.matches||!saved||e.persisted)return;
      const option=Array.from(document.querySelectorAll("#hallazgos [data-view]")).find(x=>x.dataset.view===saved.view);
      if(option&&option.getAttribute("aria-pressed")!=="true")option.click();
      fields.forEach((id,i)=>{
        const el=find(id),value=saved.values[i];
        if(!el||typeof value!=="string")return;
        if(el.tagName==="SELECT"&&!Array.from(el.options).some(x=>x.value===value))return;
        el.value=value;
        el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}));
      });
      requestAnimationFrame(()=>scrollTo(0,saved.y));
    });
  }
  const back=document.getElementById("back");
  if(back&&path==="ficha"&&document.referrer){
    const from=new URL(document.referrer);
    if(from.origin===location.origin&&from.pathname.startsWith(base+"/")&&from.pathname!==location.pathname&&history.length>1){
      back.addEventListener("click",e=>{
        if(!phone.matches||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
        if(new URL(back.href).pathname!==from.pathname)return;
        e.preventDefault();history.back();
      });
    }
  }
})();

