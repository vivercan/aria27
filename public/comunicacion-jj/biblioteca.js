"use strict";
const list = document.querySelector("#skills");
const orderButtons = [...document.querySelectorAll("[data-order]")];
let library = [];
let order = "votes";
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const count = n => n.toLocaleString("es-MX");
const score = item => item.checks.length ? item.checks.filter(check => check[1]).length / item.checks.length : -1;
function card(item) {
  const e = escapeHTML;
  const date = new Intl.DateTimeFormat("es-MX",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(item.date+"T12:00:00Z"));
  const votes = item.votes === null ? "Sin conteo individual de estrellas" : count(item.votes)+" estrellas en GitHub";
  const passes = item.checks.filter(check => check[1]).length;
  const test = item.checks.length ? passes+" de "+item.checks.length+" criterios cumplidos" : "Pendiente de prueba";
  const checks = item.checks.map(([label, passed]) => "<li>"+(passed?"Cumplió":"No cumplió")+" · "+e(label)+"</li>").join("");
  const video = item.video && /^[\w-]{11}$/.test(item.video[0]) ? '<details class="video" data-video="'+e(item.video[0])+'"><summary>Ver video · '+e(item.video[1])+'</summary><div></div><a target="_blank" rel="noopener" href="https://www.youtube.com/watch?v='+e(item.video[0])+'">Abrir en YouTube</a></details>' : "";
  return '<article class="skill-card" id="'+e(item.id)+'"><div class="byline">'+e(item.author)+'</div><h2>'+e(item.name)+'</h2><p>'+e(item.desc)+'</p><blockquote>'+e(item.task)+'</blockquote><p>'+e(item.how)+'</p><p class="metric">'+e(order==="votes"?votes:test)+'</p><a class="download" href="descargas/'+e(item.id)+'.zip" download>Descargar ZIP</a><details><summary>Ver prueba y fuente</summary><p><b>'+e(test)+'</b> · '+e(date)+'</p><p>'+e(item.scope)+'</p><ul>'+checks+'</ul><p>'+e(votes)+' · '+e(date)+'</p><a href="'+e(item.source)+'" target="_blank" rel="noopener">Consultar versión original</a></details>'+video+'</article>';
}
function render() {
  const votes = order === "votes";
  const sorted = [...library].sort((a,b) => (votes ? (b.votes ?? -1)-(a.votes ?? -1) : score(b)-score(a)) || a.name.localeCompare(b.name,"es"));
  list.innerHTML = sorted.map(card).join("");
  document.querySelector("#criterio").textContent = votes ? "Orden por estrellas públicas de GitHub. Solo contamos repositorios dedicados a un skill. Los de colecciones aparecen al final, sin cifra individual." : "Orden por proporción de criterios cumplidos en las pruebas de Comunicación JJ. Cada ficha muestra el ejercicio, el resultado y sus límites. Los empates se ordenan por nombre.";
  orderButtons.forEach(button => button.setAttribute("aria-pressed",String(order === button.dataset.order)));
}
orderButtons.forEach(button => button.addEventListener("click",() => {order=button.dataset.order;render();}));
list.addEventListener("toggle",event => {
  const details=event.target;
  if (!details.open || !details.matches("details.video") || details.querySelector("iframe")) return;
  const player=document.createElement("iframe");
  player.title=details.querySelector("summary").textContent;
  player.src="https://www.youtube-nocookie.com/embed/"+details.dataset.video;
  player.referrerPolicy="strict-origin-when-cross-origin";
  player.allowFullscreen=true;
  details.querySelector("div").append(player);
},true);
async function init() {
  const response=await fetch("biblioteca.json",{cache:"no-cache"});
  if (!response.ok) throw Error();
  library=await response.json();
  render();
  const id=location.hash.slice(1);
  if (id) document.getElementById(id)?.scrollIntoView();
}
init().catch(() => {list.textContent="No se pudo cargar la biblioteca. Actualiza la página para volver a intentarlo.";});
