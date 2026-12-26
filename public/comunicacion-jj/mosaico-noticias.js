"use strict";
// Compatibilidad con futuras altas de noticias: los artículos anteriores ya son HTML estático.
// Mantiene identificadores, temas, contenido íntegro, enlaces y la lógica de búsqueda.
(() => {
 const labels={modelos:"Modelos",agentes:"Agentes",desarrollo:"Desarrollo",productividad:"Productividad",audiovisual:"Audio y video"};
 const covers={modelos:"modelos",agentes:"agentes",desarrollo:"codigo",productividad:"productividad",audiovisual:"video"};
 const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
 const normalize=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const fallback=(article,topic)=>{const s=normalize(article.id+" "+article.querySelector("h2")?.textContent);for(const [test,key] of [[/sql|database|base de datos|excel|documento|factura/,"datos"],[/gpu|vram|nvidia/,"gpu"],[/voz|audio|transcri|subtitul|speech/,"voz"],[/evalu|prueba|benchmark|audit/,"evaluacion"],[/video|cinema|encuadre|montaje/,"video"],[/diseno|imagen|vector|captura/,"diseno"],[/modelo|llm|pesos|ollama/,"modelos"],[/movil|android|telefono/,"movil"],[/servidor|infra|cloud/,"infra"],[/codigo|code|terminal|github/,"codigo"]])if(test.test(s))return key;return covers[topic]||"productividad";};
 for(const article of document.querySelectorAll("#titulares article:not(.news-card)")){
  const title=article.querySelector("h2");if(!title)continue;
  const first=title.nextElementSibling?.matches("p")?title.nextElementSibling:null;
  const topics=(article.dataset.temas||"").split(" ").filter(Boolean);
  const media=article.querySelector("video,iframe,img");
  const date=article.querySelector("time")?.cloneNode(true);
  const href=[...article.querySelectorAll("a[href]")].find(a=>a.href.startsWith("https://"));
  const body=make("div","news-body"),meta=make("div","news-meta"),fig=make("figure","news-visual");
  if(media){
   if(media.matches("video,iframe"))fig.classList.add("news-video");
   fig.append(media,make("figcaption",null,media.matches("video,iframe")?"Video de la noticia":"Imagen de la noticia"));
  }else{
   const tile=make("a","source-tile");tile.href=href?.href||"#"+article.id;tile.target="_blank";tile.rel="noopener noreferrer";
   let site="Publicación original";try{site=new URL(tile.href).hostname.replace(/^www\./,"")}catch{}
   tile.append(make("span",null,"FUENTE ORIGINAL"),make("strong",null,site),make("small",null,"Consultar publicación ↗"));
   fig.classList.add("news-source-tile");fig.append(tile,make("figcaption",null,"Sin captura documental verificada."));
  }
  meta.append(make("span",null,topics.slice(0,2).map(t=>labels[t]||t).join(" · ")));if(date)meta.append(date);
  const intro=make("div","news-intro");if(first)intro.append(first);
  const action=make("div","news-actions");
  if(href){const a=make("a","news-source","Abrir fuente ↗");a.href=href.href;action.append(a);}
  const details=make("details","news-details"),summary=make("summary",null,"Leer noticia completa"),full=make("div","news-full");
  body.append(meta,title,intro,action,details);full.append(...article.childNodes);details.append(summary,full);
  article.classList.add("news-card");article.append(fig,body);
 }
})();

/* Un único reproductor en la imagen cuando su carátula coincide. */
for(const article of document.querySelectorAll("#titulares article.news-card")){
 const fig=article.querySelector(".news-visual"),video=article.querySelector("video");
 if(!fig||!video)continue;
 const image=fig.querySelector("img");
 if(!fig.contains(video)&&image&&video.poster&&image.src===video.poster){
   image.replaceWith(video);fig.classList.add("news-video");
   video.removeAttribute("style");
 }
 if(!fig.contains(video)||video.closest(".news-screen"))continue;
 const screen=document.createElement("div");screen.className="news-screen";
 video.before(screen);screen.append(video);
 const play=document.createElement("button");play.type="button";play.className="signal-mini-play";
 play.textContent="▶";play.setAttribute("aria-label","Reproducir cápsula: "+(article.querySelector("h2")?.textContent||"noticia"));
 screen.append(play);
 play.addEventListener("click",()=>video.play().catch(()=>{}));
 video.addEventListener("play",()=>{play.hidden=true;});
 video.addEventListener("ended",()=>{play.hidden=false;});
}

// Las nuevas altas sin imagen documental no muestran ilustraciones genéricas.
for(const article of document.querySelectorAll("#titulares article.news-card")){
 const fig=article.querySelector(".news-visual"),img=fig?.querySelector("img[src^='medios/editorial-']");
 if(!img||fig.querySelector("video,iframe"))continue;
 const source=article.querySelector(".news-source,a[href^='https://']");if(!source)continue;
 const tile=document.createElement("a");tile.className="source-tile";tile.href=source.href;tile.target="_blank";tile.rel="noopener noreferrer";
 const label=document.createElement("span");label.textContent="FUENTE ORIGINAL";
 const name=document.createElement("strong");name.textContent=new URL(source.href).hostname.replace(/^www\./,"");
 const action=document.createElement("small");action.textContent="Consultar publicación ↗";
 const credit=document.createElement("figcaption");credit.textContent="Sin captura documental verificada.";
 tile.append(label,name,action);fig.classList.add("news-source-tile");fig.replaceChildren(tile,credit);
}

/* Lectura primero: una portada o titular debe abrir el resumen local en español.
   El enlace del editor conserva su propósito como evidencia al final de la noticia. */
(()=> {
 const openStory=(s,scroll=false)=>{const detail=s.querySelector("details.news-details");if(detail){detail.open=true;if(scroll)s.scrollIntoView({block:"start"});}};
 for(const s of document.querySelectorAll("#titulares article[id]")){
  const detail=s.querySelector("details.news-details"),head=s.querySelector("h2"),full=detail?.querySelector(".news-full"),actions=s.querySelector(".news-actions");
  if(!detail||!head)continue;
  const summary=detail.querySelector("summary");if(summary)summary.textContent="Leer resumen completo en español";
  if(full&&actions){actions.querySelectorAll("a").forEach(a=>{a.textContent="Fuente original ↗";a.target="_blank";a.rel="noopener noreferrer";});full.append(actions);}
  const headingLink=document.createElement("a");headingLink.href="#"+s.id;headingLink.textContent=head.textContent;headingLink.style.color="inherit";headingLink.addEventListener("click",e=>{e.preventDefault();openStory(s);});head.replaceChildren(headingLink);
  for(const a of s.querySelectorAll("figure.news-visual > a")){if(a.querySelector("video,iframe"))continue;a.href="#"+s.id;a.removeAttribute("target");a.removeAttribute("rel");a.setAttribute("aria-label","Leer en español: "+head.textContent);const label=a.querySelector("small");if(label)label.textContent="Leer resumen en español";a.addEventListener("click",e=>{e.preventDefault();openStory(s);});}
 }
 function openHash(){let id;try{id=decodeURIComponent(location.hash.slice(1));}catch{return}const s=document.getElementById(id);if(s?.matches("#titulares article"))openStory(s,true);}
 window.addEventListener("hashchange",openHash);openHash();
})();
