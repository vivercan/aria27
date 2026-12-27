"use strict";
(()=>{
 for(const card of document.querySelectorAll("#titulares article[id]")){
  const title=card.querySelector("h2"),body=card.querySelector(".news-body")||card;if(!title)continue;
  const target=SignalReader.href("noticia",card.id),v=card.querySelector("video"),meta=card.querySelector(".news-meta span")?.textContent||card.dataset.temas;
  if(!card.querySelector(":scope > .reader-visual"))card.prepend(SignalReader.visual(card.id,title.textContent.trim(),meta,!!v,target));
  const heading=document.createElement("a");heading.href=target;heading.textContent=title.textContent;title.replaceChildren(heading);
  // El mosaico anterior movió las fuentes al contenido desplegable. El acceso local
  // a la ficha debe quedar visible aun con ese desplegable cerrado.
  let actions=body.querySelector(":scope > .reader-local-actions");
  if(!actions){actions=document.createElement("div");actions.className="news-actions reader-local-actions";const details=body.querySelector(":scope > .news-details");if(details)details.before(actions);else body.append(actions)}
  if(!actions.querySelector(".reader-more")){const a=document.createElement("a");a.className="reader-more";a.href=target;a.textContent="Ver más";actions.prepend(a)}
 }
})();
