"use strict";
(()=>{
 for(const card of document.querySelectorAll("#titulares article[id]")){
  const title=card.querySelector("h2"),body=card.querySelector(".news-body")||card;if(!title)continue;
  const target=SignalReader.href("noticia",card.id),v=card.querySelector("video"),meta=card.querySelector(".news-meta span")?.textContent||card.dataset.temas;
  if(!card.querySelector(":scope > .reader-visual"))card.prepend(SignalReader.visual(card.id,title.textContent.trim(),meta,!!v,target));
  if(!title.querySelector("a")){const a=document.createElement("a");a.href=target;a.textContent=title.textContent;title.replaceChildren(a)}
  let actions=card.querySelector(".news-actions");
  if(!actions){actions=document.createElement("div");actions.className="news-actions";body.append(actions)}
  if(!actions.querySelector(".reader-more")){const a=document.createElement("a");a.className="reader-more";a.href=target;a.textContent="Ver más";actions.prepend(a)}
 }
})();
