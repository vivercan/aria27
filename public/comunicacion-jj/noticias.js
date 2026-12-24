"use strict";
const controls = document.querySelector("#intereses");
const interests = [...controls.querySelectorAll("input")];
const articles = [...document.querySelectorAll("#titulares article")];
const query = document.querySelector("#news-query");
const normalize = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const corpus = new Map(articles.map(story=>[story,normalize(story.textContent)]));
const storageKey = "timonfx27.intereses";
let previous = [];
try {
  const value = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(value)) previous = value;
} catch {}
for (const input of interests) input.checked = previous.includes(input.value);
function filterNews() {
  const active = interests.filter(input => input.checked).map(input => input.value);
  const words = normalize(query.value.trim()).split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const story of articles) {
    const topics = story.dataset.temas.split(" ");
    story.hidden = (active.length > 0 && !active.some(topic => topics.includes(topic))) || !words.every(word=>corpus.get(story).includes(word));
    if (!story.hidden) shown++;
  }
  document.querySelector("#estado-noticias").textContent = shown === 0
    ? "No hay coincidencias. Prueba otra búsqueda o restablece los intereses."
    : shown + (shown === 1 ? " noticia" : " noticias");
  try { localStorage.setItem(storageKey, JSON.stringify(active)); } catch {}
}
controls.hidden = false;
query.parentElement.hidden=false;
controls.addEventListener("change", filterNews);
query.addEventListener("input",filterNews);
query.value=new URLSearchParams(location.search).get("q")||"";
document.querySelector("#reset").addEventListener("click", () => {
  for (const input of interests) input.checked = false;
  query.value="";
  filterNews();
});
filterNews();
function revealLinkedStory() {
  const story = articles.find(article => "#" + article.id === window.location.hash);
  if (story && story.hidden) {
    story.hidden = false;
    document.querySelector("#estado-noticias").textContent = "También se muestra la noticia del enlace.";
    story.scrollIntoView();
  }
}
window.addEventListener("hashchange", revealLinkedStory);
revealLinkedStory();

// Carga la primera imagen de videos cercanos a la pantalla sin reproducirlos.
if("IntersectionObserver" in window){
 const observer=new IntersectionObserver(items=>{for(const item of items){if(!item.isIntersecting)continue;const v=item.target;observer.unobserve(v);if(v.poster||!v.paused)continue;v.addEventListener("loadedmetadata",()=>{if(v.paused&&v.currentTime===0&&Number.isFinite(v.duration)&&v.duration>0.2){try{v.currentTime=0.12;}catch{}}},{once:true});v.preload="metadata";}},{rootMargin:"180px"});
 document.querySelectorAll("#titulares video").forEach(v=>observer.observe(v));
}
