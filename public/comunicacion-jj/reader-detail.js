"use strict";
(async()=>{
 const $=id=>document.getElementById(id),root=$("detail-content"),p=new URLSearchParams(location.search),id=p.get("id"),type=p.get("tipo"),date=p.get("fecha");
 const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
 const isAsset=x=>typeof x==="string"&&/^(?:fuentes|medios|demos-catalogo|descargas)\/[\w.-]+$/.test(x);
 const https=x=>{try{return new URL(x).protocol==="https:"}catch{return false}};
 const link=(label,url)=>{const a=make("a",null,label);a.href=url;if(https(url)){a.target="_blank";a.rel="noopener noreferrer"}return a};
 const get=async path=>{const r=await fetch(path,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();return r.json()};
 const remote="https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/";
 const getBoth=async name=>{
  if(name!=="ediciones.json"){try{return await get(name)}catch{return get(remote+name)}}
  const rs=await Promise.allSettled([get(remote+name),get(name)]), days=new Map();
  for(const r of rs)if(r.status==="fulfilled"&&Array.isArray(r.value))for(const d of r.value){
    if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)||!Array.isArray(d.entradas))continue;
    const old=days.get(d.fecha), items=new Map((old?.entradas||[]).map(i=>[i.id,i]));
    for(const i of d.entradas)if(i&&typeof i.id==="string"&&i.id.trim())items.set(i.id,i);
    days.set(d.fecha,{...old,...d,entradas:[...items.values()]});
  }
  return [...days.values()].sort((a,b)=>b.fecha.localeCompare(a.fecha));
 };
 const section=(title,...nodes)=>{const b=make("section","detail-block");b.append(make("h2",null,title),...nodes.filter(Boolean));return b};
 const paragraph=x=>make("p",null,x);
 function layout(title,meta,lead){
   const origin={noticia:"noticias.html",revision:"/comunicacion-jj",herramienta:"herramientas.html"}[type];
   const active=document.querySelector('header nav a[href="'+origin+'"]');
   if(active){active.setAttribute("aria-current","page");$("back").textContent="← Volver a "+active.textContent.trim();}
   document.title=title+" | Timón Face · JJ27";
   const heading=make("div","detail-heading");heading.append(make("p","detail-meta",meta),make("h1",null,title),make("p","detail-lead",lead));
   const body=make("div","detail-body"),aside=make("aside","detail-aside");root.replaceChildren(heading,body,aside);return {body,aside};
 }
 function clip(m){
  if(!isAsset(m?.mp4))return null;
  const v=make("video");v.controls=true;v.playsInline=true;v.preload="none";v.src=m.mp4;if(isAsset(m.imagen))v.poster=m.imagen;
  if(isAsset(m.subtitulos)){const t=make("track");t.kind="captions";t.srclang="es";t.label="Español";t.src=m.subtitulos;v.append(t)}
  return section(m.titulo||"Vídeo en español",v);
 }
 function evidence(m){if(!isAsset(m?.imagen))return null;const f=make("figure"),img=make("img");img.src=m.imagen;img.alt=m.credito||"Imagen documental del editor";img.loading="lazy";f.append(img);const c=make("figcaption");c.append(https(m.imagenFuente)?link(m.credito||"Imagen del editor",m.imagenFuente):document.createTextNode(m.credito||"Imagen documental"));f.append(c);return section("Imagen de la fuente",f)}
 function sources(arr){const b=section("Fuentes y documentación");b.classList.add("detail-sources");const seen=new Set();for(const [label,url] of arr)if(https(url)&&!seen.has(url)){seen.add(url);b.append(link(label,url))}return b}
 function organize(){
   const body=root.querySelector(".detail-body"),aside=root.querySelector(".detail-aside");
   if(!body||!aside)return;
   const source=body.querySelector(".detail-sources");
   const visual=aside.querySelector(".reader-visual"),proof=aside.querySelector("figure img");
   if(visual){
     if(proof)visual.closest("section").remove();
     else{
       const image=visual.querySelector("img"),figure=make("figure","detail-art");
       while(visual.firstChild)figure.append(visual.firstChild);
       if(visual.dataset.coverCredit)figure.append(make("figcaption",null,visual.dataset.coverCredit));
       visual.replaceWith(figure);
       if(image)image.loading="eager";
       if(image&&/https?:\/\//i.test(image.alt))image.alt="Imagen de la fuente";
       figure.closest("section").querySelector("h2").textContent=image?.alt||"Ilustración editorial";
     }
   }
   for(const image of aside.querySelectorAll("figure img")){
     const expand=link("","");expand.href=image.getAttribute("src");expand.className="detail-zoom";
     expand.target="_blank";expand.rel="noopener";expand.setAttribute("aria-label","Abrir imagen a tamaño completo en otra pestaña");
     image.before(expand);expand.append(image,make("span",null,"Ampliar ↗"));
   }
   if(source?.querySelector("a"))aside.append(source);
   else source?.remove();
   if(/\bhash\b/i.test(body.textContent)){
     const text=paragraph("Un hash es una huella digital del archivo. Si la huella cambia al copiarlo, el contenido también cambió.");
     const gloss=section("¿Qué es un hash?",text);gloss.classList.add("detail-gloss");
     body.append(gloss);
   }
 }
 function clean(node){
  // Conserva la explicación original, no ejecuta códigos importados.
  const c=node.cloneNode(true);c.querySelectorAll("script,iframe,object,embed,form,style").forEach(x=>x.remove());
  for(const n of [c,...c.querySelectorAll("*")])for(const attr of [...n.attributes])if(/^on/i.test(attr.name)||/^(href|src|poster)$/i.test(attr.name)&&!https(attr.value)&&!isAsset(attr.value)&&!attr.value.startsWith("#"))n.removeAttribute(attr.name);
  for(const a of c.querySelectorAll("a[href^='https://']")){a.target="_blank";a.rel="noopener noreferrer"}return c;
 }
 try{
  if(!/^[\w-]+$/.test(id||""))throw Error();
  if(type==="noticia"){
   const response=await fetch("noticias.html",{signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error();
   const doc=new DOMParser().parseFromString(await response.text(),"text/html"),a=doc.getElementById(id);if(!a||a.tagName!=="ARTICLE")throw Error();
   const title=a.querySelector("h2").textContent.trim(),intro=a.querySelector(".news-intro p,p")?.textContent?.trim()||"",meta=[a.querySelector(".news-meta span")?.textContent?.trim(),a.querySelector(".news-meta time")?.textContent?.trim()].filter(Boolean).join(" · "),fig=a.querySelector(".news-visual"),v=fig?.querySelector("video")||a.querySelector("video"),img=fig?.querySelector("img"),m={mp4:v?.querySelector("source")?.getAttribute("src")||v?.getAttribute("src"),imagen:v?.getAttribute("poster")||img?.getAttribute("src"),subtitulos:v?.querySelector("track")?.getAttribute("src"),credito:fig?.querySelector("figcaption")?.textContent?.trim(),imagenFuente:fig?.querySelector("figcaption a")?.getAttribute("href")};
   const {body,aside}=layout(title,meta,intro);$("back").href="noticias.html#"+id;
   const full=a.querySelector(".news-full");
   if(full&&full.textContent.trim()){const detail=clean(full);
   const first=detail.querySelector("p");if(first&&intro&&first.textContent.trim().endsWith(intro)&&detail.querySelectorAll("p").length>1)first.remove();

   body.append(section("Qué significa y cómo aprovecharlo",detail))}
   else body.append(section("Qué se sabe",paragraph("La publicación disponible contiene el resumen anterior. No hay una prueba independiente adicional documentada.")));
   const c=clip(m);if(c)aside.append(c);else aside.append(section("Uso ilustrativo",SignalReader.visual(id,title,meta,false,location.href)));
   const e=evidence(m);if(e)aside.append(e);
   const entry=JJAccess.button(a.querySelector(".news-source")?.href,id,title,null,true);if(entry)root.querySelector(".detail-heading").append(entry);
   const shown=new Set([...body.querySelectorAll("a[href]")].map(a=>a.href));const links=[...a.querySelectorAll("a[href^='https://']")].filter(x=>!shown.has(x.href));if(links.length)body.append(sources(links.map(x=>[x.textContent.trim()||"Fuente de la información",x.getAttribute("href")])));
  }else if(type==="revision"||type==="herramienta"){
   const [rows,media]=await Promise.all([getBoth(type==="revision"?"ediciones.json":"catalogo.json"),get("catalogo-medios.json").catch(()=>({}))]);
   let item,day;if(type==="revision"){day=rows.find(d=>d.fecha===date);item=day?.entradas.find(x=>x.id===id)}else item=rows.find(x=>x.id===id);if(!item)throw Error();
   const m=(type==="revision"&&date>"2026-12-27")?(item.multimedia||{}):(media[id]||item.multimedia||{}),title=type==="revision"?item.titulo:item.nombre,lead=type==="revision"?item.breve||item.resuelve:item.funcion;
   const {body,aside}=layout(title,[type==="revision"?item.nombre:item.editor,day?.fecha||"Incorporada "+item.incorporada,item.categoria||item.tipo].filter(Boolean).join(" · "),lead);$("back").href=type==="revision"?"./?edicion="+encodeURIComponent(date)+"#daily":"herramientas.html#herr-"+id;
   if(type==="revision"){
     body.append(section("Para qué sirve",paragraph(item.resuelve)),section("Prueba y alcance",paragraph(item.prueba||"Sin probar")),section("Cuándo descartarla",paragraph(item.limite||"Sin límite documentado")),section("Idioma y región",paragraph([item.idioma,item.region].filter(Boolean).join(" · "))));
     
   }else{
     body.append(section("Cómo probar",paragraph(item.prueba)),section("Qué hacer",paragraph(item.accion)));
     if(item.novedad)body.append(section("Novedad oficial · "+item.novedad.fecha,paragraph(item.novedad.cambio)));
     
   }
   const c=clip(m);if(c)aside.append(c);else aside.append(section("Uso ilustrativo",SignalReader.visual(id,m.titulo||title,item.tipo||item.categoria,false,location.href)));const e=evidence(m);if(e)aside.append(e);
   const access=JJAccess.button(item.url,id,title,item.zip,true);if(access)root.querySelector(".detail-heading").append(access);
   const arr=[["Fuente oficial",item.url],["Anuncio oficial",item.novedad?.url||item.fuente],["Evidencia del editor",m.evidenciaUrl],["Crédito de imagen",m.imagenFuente]];if(/^[\w-]{11}$/.test(m.youtube||""))arr.push([m.tituloTutorial||"Vídeo del autor","https://www.youtube.com/watch?v="+m.youtube]);body.append(sources(arr));
  }else throw Error();
  organize();
 }catch{root.replaceChildren(paragraph("No se pudo cargar esta ficha. Puedes volver al listado y consultar el contenido original en español."));}
})();
