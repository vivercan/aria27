"use strict";
(() => {
 const root=document.getElementById("signal-desk"); if(!root)return;
 const $=id=>document.getElementById(id), make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;};
 const validAsset=s=>typeof s==="string"&&/^(?:fuentes|medios|demos-catalogo)\/[\w.-]+$/.test(s);
 const validHttps=s=>{try{return new URL(s).protocol==="https:"}catch{return false}};
 const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const link=(text,url,cls)=>{const a=make("a",cls,text);a.href=url;return a;};
 const sourceLink=(text,url,cls)=>{const a=link(text,url,cls);a.target="_blank";a.rel="noopener noreferrer";return a;};
 const realAsset=s=>validAsset(s)&&!/^medios\/editorial-/.test(s);
 const image=(src,eager=false)=>{const i=make("img");i.alt="";i.width=320;i.height=180;i.loading=eager?"eager":"lazy";i.decoding="async";i.src=src;return i;};
 const sourceName=s=>{try{return new URL(s).hostname.replace(/^www\./,"")}catch{return "Publicación original"}};
 const textCover=(el,url)=>{el.classList.add("source-tile");el.append(make("span",null,"FUENTE ORIGINAL"),make("strong",null,sourceName(url)),make("small",null,"Consultar publicación ↗"));};
 const fetchJSON=async path=>{const r=await fetch(path,{cache:"no-cache",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error("No disponible");return r.json()};
 const stories=$("desk-stories"), more=$("desk-more");let all=[],shown=8,active=[];
 try{const v=JSON.parse(localStorage.getItem("timonfx27.intereses")||"[]");if(Array.isArray(v))active=v.filter(x=>["modelos","agentes","desarrollo","productividad","audiovisual"].includes(x))}catch{}
 const filterStories=()=>active.length?all.filter(a=>active.some(t=>a.temas.includes(t))):all;
 const playCover=(e,a)=>{
   e.preventDefault();
   const player=make("video","desk-video");player.controls=true;player.playsInline=true;player.preload="none";player.src=a.mp4;
   if(validAsset(a.pic))player.poster=a.pic;
   if(validAsset(a.subs)){const t=make("track");t.kind="captions";t.label="Español";t.srclang="es";t.src=a.subs;player.append(t)}
   player.setAttribute("aria-label","Cápsula: "+a.title);
   e.currentTarget.replaceWith(player);player.focus();player.play().catch(()=>{});
 };
 function story(a,eager=false){
   const art=make("article","desk-story");art.dataset.story=a.id;
   const target="noticias.html#"+encodeURIComponent(a.id);
   const cover=link("",target,"desk-cover");cover.setAttribute("aria-label",(a.mp4?"Reproducir cápsula: ":"Leer: ")+a.title);if(realAsset(a.pic))cover.append(image(a.pic,eager));else textCover(cover,a.source);
   if(a.mp4){cover.append(make("span","desk-play","▶"));cover.addEventListener("click",e=>playCover(e,a));}
   const copy=make("div","desk-story-copy"),meta=make("div","desk-meta");meta.append(make("span",null,a.meta),make("span",null,a.date));
   const title=make("h3");title.append(link(a.title,target));
   const actions=make("div","desk-story-links");actions.append(link("Leer resumen en español →",target));
   if(validHttps(a.source))actions.append(sourceLink("Fuente original ↗",a.source));
   if(a.mp4)actions.append(make("span",null,"Video en español"));
   if(a.credit){const cred=validHttps(a.creditLink)?sourceLink(a.credit,a.creditLink,"desk-credit"):make("span","desk-credit",a.credit);actions.append(cred)}
   copy.append(meta,title,make("p",null,a.intro),actions);art.append(cover,copy);return art;
 }
 function renderStories(append=false){
   const rows=filterStories();$("desk-news-count").textContent=rows.length;
   if(!append)stories.replaceChildren();
   const start=append?stories.children.length:0;for(const [i,a] of rows.slice(start,shown).entries())stories.append(story(a,!append&&i<4));
   if(!rows.length)stories.append(make("p","desk-empty","No hay publicaciones en los intereses seleccionados. Puedes cambiarlos en Novedades."));
   more.hidden=rows.length<=shown;more.textContent="Ver las "+rows.length+" publicaciones aquí";
 }
 more.addEventListener("click",()=>{shown=filterStories().length;renderStories(true)});
 // La copia indexable también reproduce sus cápsulas cuando la red tarda.
 for(const a of stories.querySelectorAll("[data-video]"))if(validAsset(a.dataset.video))a.addEventListener("click",e=>playCover(e,{mp4:a.dataset.video,pic:a.querySelector("img")?.getAttribute("src"),title:a.closest("article").querySelector("h3")?.textContent}));
 async function loadNews(){
   const r=await fetch("noticias.html",{cache:"no-cache",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();
   const doc=new DOMParser().parseFromString(await r.text(),"text/html");
   const topics={modelos:"Modelos",agentes:"Agentes",desarrollo:"Desarrollo",productividad:"Productividad",audiovisual:"Audio y video"};
   all=[...doc.querySelectorAll("#titulares article[id]")].map(a=>{
     const fig=a.querySelector("figure.news-visual"), video=fig?.querySelector("video"), title=a.querySelector("h2")?.textContent?.trim();
     const temas=(a.dataset.temas||"").split(/\s+/).filter(Boolean);
     const mp4=video?.querySelector("source")?.getAttribute("src")||video?.getAttribute("src");
     const pic=video?.getAttribute("poster")||fig?.querySelector("img")?.getAttribute("src")||a.querySelector("img")?.getAttribute("src");
     return {id:a.id,title,temas,pic:realAsset(pic)?pic:null,mp4:validAsset(mp4)?mp4:null,subs:video?.querySelector("track")?.getAttribute("src"),date:a.querySelector(".news-meta time, time")?.textContent?.trim()||"",meta:a.querySelector(".news-meta span")?.textContent?.trim()||temas.map(t=>topics[t]||t).join(" · "),intro:a.querySelector(".news-intro p,p")?.textContent?.trim()||"",credit:fig?.querySelector("figcaption")?.textContent?.trim()||"Sin captura documental verificada.",creditLink:fig?.querySelector("figcaption a")?.getAttribute("href"),source:(a.querySelector(".news-source")||a.querySelector("a[href^='https://']"))?.getAttribute("href")};
   }).filter(a=>a.title);
   if(all.length&&!stories.querySelector("video"))renderStories();
 }
 loadNews().catch(()=>{});
 const toolList=$("desk-tool-list"), toolQuery=$("desk-tool-query"), type=$("desk-tool-type");
 function filterTools(){
   const words=normalize(toolQuery.value).trim().split(/\s+/).filter(Boolean);let count=0,total=0;
   for(const li of toolList.querySelectorAll(".desk-tool")){
     total++;li.hidden=(type.value&&li.dataset.kind!==type.value)||!words.every(w=>normalize(li.dataset.search).includes(w));if(!li.hidden)count++;
   }
   $("desk-tool-count").textContent=total;$("desk-tool-status").textContent=count===total?total+" herramientas · Listado completo":count+" de "+total+" herramientas";
   toolList.scrollTop=0;
 }
 toolQuery.addEventListener("input",filterTools);type.addEventListener("change",filterTools);filterTools();
 function tool(h,m){
   const target="herramientas.html#herr-"+encodeURIComponent(h.id),li=make("li","desk-tool");
   li.dataset.tool=h.id;li.dataset.kind=h.tipo;li.dataset.search=[h.nombre,h.editor,h.tipo,h.funcion,h.prueba].join(" ");
   const cover=link("",target,"desk-tool-cover");cover.setAttribute("aria-label","Ver ficha"+(m?.mp4?" y video":"")+" de "+h.nombre);
   if(realAsset(m?.imagen))cover.append(image(m.imagen));else textCover(cover,h.url);if(validAsset(m?.mp4))cover.append(make("span","desk-tool-play","▶"));
   const copy=make("div","desk-tool-copy");copy.append(link(h.nombre,target,"desk-tool-name"),make("p",null,h.funcion),make("small",null,h.tipo+" · "+h.editor+" · "+(h.incorporada||"")));
   const source=sourceLink("↗",h.url,"desk-open");source.setAttribute("aria-label","Fuente oficial de "+h.nombre);source.title="Fuente oficial";
   li.append(cover,copy,source);return li;
 }
 async function loadCatalog(){
   const url="https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/catalogo.json";
   const [c,m]=await Promise.allSettled([fetchJSON(url),fetchJSON("catalogo-medios.json")]);
   if(c.status!=="fulfilled"||!Array.isArray(c.value)||!c.value.length)return;
   const rows=c.value.filter(h=>h&&/^[\w-]+$/.test(h.id)&&[h.nombre,h.editor,h.tipo,h.funcion,h.prueba].every(v=>typeof v==="string")&&validHttps(h.url));
   if(rows.length!==c.value.length||new Set(rows.map(h=>h.id)).size!==rows.length)return;
   let resources={};try{resources=JSON.parse(document.getElementById("media").textContent)}catch{}
   if(m.status==="fulfilled")resources=m.value;
   const current=type.value;type.replaceChildren(new Option("Todas",""),...[...new Set(rows.map(h=>h.tipo))].sort().map(t=>new Option(t,t)));
   type.value=[...type.options].some(o=>o.value===current)?current:"";
   toolList.replaceChildren(...rows.sort((a,b)=>String(b.incorporada).localeCompare(String(a.incorporada))).map(h=>tool(h,resources[h.id])));filterTools();
 }
 loadCatalog().catch(()=>{});
})();
