"use strict";
(()=>{
 const base="https://aria.jjcrm27.com/comunicacion-jj",dialog=document.querySelector("#jj-share");
 const get=id=>document.getElementById(id);
 function canonical(){
  const current=new URL(location.href),out=new URL(base+current.pathname.slice('/comunicacion-jj'.length).replace(/^\/(index.html)?$/,''));
  for(const key of ["seccion","edicion","tipo","id","fecha","leer"]){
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