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
   const picture=make("img");picture.alt="";picture.loading="lazy";picture.decoding="async";picture.width=680;picture.height=380;picture.src="medios/editorial-"+fallback(article,topics[0])+".webp";
   fig.append(picture,make("figcaption",null,"Ilustración editorial con IA · Comunicación JJ"));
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
