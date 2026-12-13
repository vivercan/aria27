"use strict";
const controls = document.querySelector("#intereses");
const interests = [...controls.querySelectorAll("input")];
const articles = [...document.querySelectorAll("#titulares article")];
const storageKey = "timonfx27.intereses";
let previous = [];
try {
  const value = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(value)) previous = value;
} catch {}
for (const input of interests) input.checked = previous.includes(input.value);
function filterNews() {
  const active = interests.filter(input => input.checked).map(input => input.value);
  let shown = 0;
  for (const story of articles) {
    const topics = story.dataset.temas.split(" ");
    story.hidden = active.length > 0 && !active.some(topic => topics.includes(topic));
    if (!story.hidden) shown++;
  }
  document.querySelector("#estado-noticias").textContent = shown === 0
    ? "Todavía no hay noticias con esos intereses."
    : shown + (shown === 1 ? " noticia" : " noticias");
  try { localStorage.setItem(storageKey, JSON.stringify(active)); } catch {}
}
controls.hidden = false;
controls.addEventListener("change", filterNews);
document.querySelector("#reset").addEventListener("click", () => {
  for (const input of interests) input.checked = false;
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
