"use strict";
(()=>{
 const root=document.getElementById("lista");if(!root)return;
 let media={}; fetch("catalogo-medios.json").then(r=>r.ok?r.json():{}).then(m=>{media=m;for(const old of root.querySelectorAll("article[id^=herr-] > .reader-visual"))old.remove();improve()}).catch(()=>{});
 function improve(){
  for(const card of root.querySelectorAll("article[id^='herr-']")){
   if(card.querySelector(":scope > .unique-cover"))continue;
   const id=card.id.slice(5),title=card.querySelector("h3");if(!title)continue;
   const target=SignalReader.href("herramienta",id);
   const cover=SignalReader.visual(id,title.textContent,card.querySelector(".datos small")?.textContent,media[id]?.mp4||!!card.querySelector("[data-demo]"),target,media[id]?.imagenFuente?media[id].imagen:null,media[id]?.credito,title.textContent);
   const old=card.querySelector(":scope > .reader-visual");if(old)old.replaceWith(cover);else card.prepend(cover);
   if(!title.querySelector("a")){const a=document.createElement("a");a.href=target;a.textContent=title.textContent;title.replaceChildren(a)}
   if(!title.querySelector(".jj-symbol"))title.insertAdjacentHTML("afterbegin",JJAccess.badge?.(id,title.textContent,card.querySelector(".datos small")?.textContent)||"");
   const actions=card.querySelector(".acciones");
   if(actions&&!actions.querySelector(".reader-more")){const more=document.createElement("a");more.href=target;more.className="reader-more";more.textContent="Cómo usarla →";actions.prepend(more)}
  }
 }
 new MutationObserver(improve).observe(root,{childList:true,subtree:true});improve();
})();
