"use strict";
(()=>{
 const base="https://aria.jjcrm27.com/comunicacion-jj",dialog=document.querySelector("#jj-share");
 const get=id=>document.getElementById(id);
 function canonical(){
  const current=new URL(location.href),out=new URL(base+current.pathname.slice('/comunicacion-jj'.length).replace(/^\/(index.html)?$/,''));
  for(const key of ["seccion","edicion","vista","nivel","tipo","id","fecha","leer"]){
   const value=current.searchParams.get(key);
   if(value&&/^[a-zA-Z0-9_-]+$/.test(value))out.searchParams.set(key,value);
  }
  if(/^#(?:herr-|modulo-|daily$|desk-|[a-z0-9-]+$)/.test(current.hash)&&document.getElementById(current.hash.slice(1)))out.hash=current.hash;
  return out;
 }
 function show(url,title){
  const link=String(url),text=title+" · Timón Face JJ27";
  get("jj-address").value=link;
  get("jj-whatsapp").href="https://wa.me/?text="+encodeURIComponent(text+"\n"+link);
  get("jj-result").textContent="";
  get("jj-native").hidden=typeof navigator.share!=="function";
  get("jj-native").onclick=async()=>{try{await navigator.share({title:text,url:link})}catch(err){if(err.name!=="AbortError")get("jj-result").textContent="Elige WhatsApp o copia el enlace."}};
  get("jj-copy").onclick=async()=>{try{await navigator.clipboard.writeText(link);get("jj-result").textContent="Enlace copiado."}catch{get("jj-address").focus();get("jj-address").select();get("jj-result").textContent="Selecciona Copiar en tu dispositivo."}};
  dialog.showModal();
 }
 get("jj-close").onclick=()=>dialog.close();
 document.addEventListener("click",ev=>{
  const btn=ev.target.closest("[data-jj-share]");if(!btn)return;
  const article=btn.closest(".skill-card"),url=canonical();
  if(article){url.hash=article.id;url.search="";}
  if(btn.dataset.readId){url.search="";url.searchParams.set("leer",btn.dataset.readId)}
  show(url,article?.querySelector("h3")?.textContent||btn.dataset.readTitle||document.querySelector("#detail-content h1")?.textContent||document.title.split("|")[0].trim())
 });
})();
// Agrupar los controles en pantallas estrechas sin perder su estado.
(()=>{
 const small=matchMedia("(max-width: 840px)");
 const wraps=[];
 function fold(label,nodes){
  nodes=nodes.filter(Boolean);if(!nodes.length)return;
  const box=document.createElement("details"),sum=document.createElement("summary");
  box.className="jj-fold";sum.textContent=label;box.append(sum);nodes[0].before(box);box.append(...nodes);wraps.push(box);
 }
 const $=s=>document.querySelector(s);
 if($("#skills")){
  const row=$(".searchbar"),search=$("#skill-buscar").parentElement;
  $(".toolbar").before(search);search.classList.add("solo-search");
  fold("Ordenar y filtrar",[$(".toolbar"),row,$(".quick")]);
  wraps[0].classList.add("jj-tools");
  fold("Ver demostración en video",[$("#avance")]);
 }
 if($("#daily"))fold("Historial, recomendaciones y nivel",[$(".ledger"),$("#filter")]);
 if($("#intereses"))fold("Elegir mis temas",[$("#intereses")]);
 if($("#temario"))fold("Programa y avance",[$(".programa")]);
 if($("#lista"))fold("Filtrar por categoría",[$("#filtros")]);
 if($("#feed"))fold("Filtrar por tema",[$("#filters")]);
 if($("#semanas"))fold("Mes y editor",[$("#mes")?.parentElement,$("#editor")?.parentElement]);
 const sync=()=>{for(const box of wraps)box.open=!small.matches&&!box.classList.contains("jj-tools")};
 sync();small.addEventListener("change",sync);
 if(!$("#signal-desk")){const nav=$("header nav");if(nav)nav.before($("#jj-actions"))}
})();
if(document.querySelector("#skills")){
 const dialog=document.createElement("dialog");
 dialog.id="jj-picture";
 dialog.innerHTML='<form method="dialog"><strong></strong><button>Cerrar ×</button></form><div></div><p></p>';
 document.body.append(dialog);
 document.addEventListener("click",event=>{
  const btn=event.target.closest(".jj-zoom");if(!btn)return;
  const row=btn.closest("article");
  dialog.querySelector("strong").textContent=row.querySelector("h3").textContent;
  dialog.querySelector("div").replaceChildren(btn.firstElementChild.cloneNode(true));
  dialog.querySelector("p").textContent=row.querySelector(".skill-use").textContent;
  dialog.showModal();
 });
}