"use strict";
(() => {
  const spot = document.getElementById("avance");
  if (!spot) return;
  spot.innerHTML = `<div class="estreno"><video class="avance-real" controls autoplay muted playsinline loop preload="metadata" poster="medios/portada.webp" aria-label="Demostración en español de conciliación de tarifas"><source src="medios/portada.mp4" type="video/mp4"><track default kind="captions" srclang="es" label="Español" src="medios/portada.vtt"></video><div class="pie-video"><small>Demostración · 24 segundos</small><strong>Encuentra la diferencia de tarifa</strong><span>Cuatro folios. Dos discrepancias. Un saldo de 900 pesos.</span><a class="video-skill" href="descargas/xlsx.zip" download>Descargar XLSX</a><button type="button" class="extracto">Ver fragmento: crear un skill · 1:28</button></div></div>`;
  const toggle=spot.querySelector(".extracto"), player=spot.querySelector("video"), caption=spot.querySelector(".pie-video"), title=caption.querySelector("strong"), description=caption.querySelector("span"), tag=caption.querySelector("small"), action=caption.querySelector("a");
  let frame=null;
  toggle.addEventListener("click",()=>{
    if(frame){
      frame.replaceWith(player); frame=null; title.textContent="Encuentra la diferencia de tarifa";description.textContent="Cuatro folios. Dos discrepancias. Un saldo de 900 pesos.";tag.textContent="Demostración · 24 segundos";action.textContent="Descargar XLSX";action.href="descargas/xlsx.zip";action.download="";action.removeAttribute("target");toggle.textContent="Ver fragmento: crear un skill · 1:28";player.play().catch(()=>{});return;
    }
    player.pause();frame=document.createElement("iframe");frame.src="https://www.youtube-nocookie.com/embed/EtB5reIga4M?start=173&end=261&autoplay=1&hl=es";frame.title="Crear una habilidad en Claude · Javier Sáez Hurtado";frame.allow="autoplay; encrypted-media; fullscreen";frame.referrerPolicy="strict-origin-when-cross-origin";frame.allowFullscreen=true;player.replaceWith(frame);
    title.textContent="Cómo crear tu primera habilidad";description.textContent="Javier Sáez Hurtado · del minuto 2:53 al 4:21.";tag.textContent="Tutorial en español";action.textContent="Abrir en YouTube";action.href="https://www.youtube.com/watch?v=EtB5reIga4M&t=173";action.target="_blank";action.rel="noopener";action.removeAttribute("download");toggle.textContent="Volver a la demo de tarifas";
  });
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) spot.querySelector("video").pause();
})();
