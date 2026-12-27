"use strict";
(()=>{
 const root=document.getElementById("lista");if(!root)return;
 function improve(){
  for(const card of root.querySelectorAll("article[id^='herr-']")){
   if(card.querySelector(":scope > .reader-visual"))continue;
   const id=card.id.slice(5),title=card.querySelector("h3");if(!title)continue;
   const target=SignalReader.href("herramienta",id);
   card.prepend(SignalReader.visual(id,title.textContent,card.querySelector(".datos small")?.textContent,!!card.querySelector("[data-demo]"),target));
   const a=document.createElement("a");a.href=target;a.textContent=title.textContent;title.replaceChildren(a);
   const actions=card.querySelector(".acciones");
   if(actions){const more=document.createElement("a");more.href=target;more.className="reader-more";more.textContent="Ver más";actions.prepend(more)}
  }
 }
 new MutationObserver(improve).observe(root,{childList:true,subtree:true});improve();
})();
