const jjLicencias = {"openspec": "MIT", "agent-sprite-forge": "MIT", "agensh": "MIT", "diffusers-python": "Apache-2.0", "hf-hub": "Apache-2.0", "cowagent": "MIT", "openagentcore": "MIT", "browsewright": "MIT", "orso": "MIT", "chatporteur": "Apache-2.0", "local-rag": "MIT", "trama": "MIT", "opencode": "MIT", "n8n-werk": "Apache-2.0", "noyce": "Apache-2.0", "lmsafe": "MIT", "patchbay": "MIT", "host-headroom": "MIT", "qwen-code": "Apache-2.0", "ace-music": "Apache-2.0", "promptfoo-evaluaciones": "MIT", "openai-python-multimedia": "Apache-2.0", "langchain-busqueda-herramientas": "MIT", "docling": "MIT", "freehand": "MIT", "skills": "MIT", "agents": "MIT"};
"use strict";
const feed =
  "https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/catalogo.json";
const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fecha = (s) =>
  new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(s + "T12:00:00Z"));
const txt = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const https = (s) => {
  try {
    return new URL(s).protocol === "https:";
  } catch {
    return false;
  }
};
const dia = (s) =>
  /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s));
const enlace = (url, label) =>
  !https(url) ? esc(label) : '<a href="' +
  esc(url) +
  '" target="_blank" rel="noopener noreferrer">' +
  esc(label) +
  "</a>";
function accionPrincipal(h) {
  if (h.id === "skill-creator" || h.id === "xlsx") {
    return '<a class="jj-get" href="descargas/' + h.id + '.zip" download>Descargar ZIP</a>';
  }
  return JJAccess.html(h.url,h.id,h.nombre);
}
let items = [],
  tema = "Todas",
  vista = "catalogo",
  aviso = "";
let favoritos = new Set();
try {
  favoritos = new Set(
    JSON.parse(localStorage.getItem("senal.mis-herramientas") || "[]"),
  );
} catch {}
function validar(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error("Catálogo vacío");
  const ids = new Set();
  for (const h of rows) {
    if (
      !h ||
      !["id", "nombre", "editor", "tipo", "funcion", "prueba", "accion"].every(
        (k) => typeof h[k] === "string" && h[k].trim(),
      ) ||
      !https(h.url) ||
      !dia(h.incorporada) ||
      ids.has(h.id)
    )
      throw Error("Ficha inválida");
    if (
      h.novedad &&
      (!dia(h.novedad.fecha) || !https(h.novedad.url) || !h.novedad.cambio)
    )
      throw Error("Lanzamiento inválido");
    ids.add(h.id);
  }
  return rows
    .slice()
    .sort((a, b) => b.incorporada.localeCompare(a.incorporada));
}
let recursos = {};
function audiovisual(h) {
  const m = recursos[h.id] || h.multimedia;
  if (!m || !m.imagen) return '<figure class="medio"><a class="source-tile" href="'+esc(h.url)+'" target="_blank" rel="noopener noreferrer"><span>FUENTE ORIGINAL</span><strong>'+esc(h.editor)+'</strong><small>Consultar publicación ↗</small></a><figcaption>Sin captura documental verificada.</figcaption></figure>';
  const img = esc(m.imagen), nombre = esc(h.nombre);
  const miniatura = '<img src="'+img+'" width="640" height="360" loading="'+(items.indexOf(h)<6?'eager':'lazy')+'" decoding="async" alt="'+esc(m.credito)+'">';
  const portada = m.mp4
    ? '<button type="button" class="reproducir" data-demo="'+esc(h.id)+'" aria-label="Ver video de '+nombre+'">'+miniatura+'<span class="sello-play"><i aria-hidden="true">▶</i> Ver demo JJ</span></button>'
    : https(m.imagenFuente) ? '<a href="'+esc(m.imagenFuente)+'" target="_blank" rel="noopener">'+miniatura+'</a>' : miniatura;
  return '<figure class="medio"><div class="pantalla">'+portada+'</div><figcaption>Imagen · '+enlace(m.imagenFuente,m.credito)+'</figcaption></figure>';
}
function fuentes(h) {
  const m = recursos[h.id] || h.multimedia || {};
  const url = m.evidenciaUrl || h.novedad?.url || h.url;
  const tutorial = m.youtube && /^[\w-]{11}$/.test(m.youtube)
    ? '<button class="tutorial-link" data-tutorial="'+esc(h.id)+'">Ver video complementario</button>' : '';
  return '<div class="origen">'+enlace(url,'Fuente de la información · '+h.editor)+tutorial+'</div>';
}
function reproducir(button, id, externo) {
  const h=items.find(i=>i.id===id), m=recursos[id] || h?.multimedia;
  const caja=button.closest('article')?.querySelector('.pantalla');
  if (!m || !caja) return;
  if (externo) {
    const frame=document.createElement('iframe');frame.title=m.tituloTutorial || 'Video en español';frame.src='https://www.youtube-nocookie.com/embed/'+m.youtube+'?hl=es&cc_lang_pref=es&autoplay=1'+(Number.isInteger(m.inicio)?'&start='+m.inicio:'')+(Number.isInteger(m.fin)?'&end='+m.fin:'');frame.allow='autoplay; encrypted-media; fullscreen';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allowFullscreen=true;
    const respaldo=document.createElement('a');respaldo.href='https://www.youtube.com/watch?v='+m.youtube;respaldo.target='_blank';respaldo.rel='noopener';respaldo.textContent=(m.canal ? m.canal+' · ' : '')+(m.tituloTutorial || 'Abrir en YouTube');respaldo.className='alternativa';caja.replaceChildren(frame,respaldo);
  } else {
    const video=document.createElement('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.poster=m.imagen;video.src=m.mp4;video.setAttribute('aria-label',m.titulo || ('Video de '+h.nombre));
    if(m.subtitulos){const cc=document.createElement('track');cc.kind='captions';cc.srclang='es';cc.label='Español';cc.src=m.subtitulos;video.append(cc);}
    caja.replaceChildren(video);video.play().catch(()=>{});
  }
}

function ficha(h) {
  const n = h.novedad,
    guardada = favoritos.has(h.id);
  return (
    '<article id="herr-'+esc(h.id)+'">'+audiovisual(h)+'<div class="dusk-tool-body"><div class="datos"><small>' +
    esc(h.tipo) + (jjLicencias[h.id]?" · "+esc(jjLicencias[h.id]):"") +
    "</small><span>" +
    esc(h.editor) + (vista==="novedades"?" · Incorporada: "+esc(fecha(h.incorporada)):"") +
    "</span></div><h3>" +
    esc(h.nombre) +
    "</h3><p>" +
    esc(h.funcion) +
    '</p>'+fuentes(h)+'<details class="prueba"><summary>Prueba sugerida y límites</summary><p>' +
    esc(h.prueba) +
    "</p></details>" +
    (n
      ? "<details " +
        (vista === "novedades" ? "open" : "") +
        "><summary>Novedad del " +
        esc(fecha(n.fecha)) +
        "</summary><p>" +
        esc(n.cambio) +
        "</p>" +
        enlace(n.url, "Ver anuncio oficial") +
        "</details>"
      : "") +
    '<div class="acciones">' +
    accionPrincipal(h) +
    '<button data-id="' +
    esc(h.id) +
    '" aria-pressed="' +
    guardada +
    '">' +
    (guardada ? "✓ Me sirve" : "Me sirve") +
    "</button></div></div></article>"
  );
}
function render() {
  if (!items.length) return;
  const h = items[0],
    esBase = h.incorporada === "2026-12-13" && !h.novedad;
  $("#portada").innerHTML =
    '<div class="principal"><small>' +
    (esBase ? "Selección de apertura" : "Última incorporación") +
    " · " +
    esc(fecha(h.incorporada)) +
    "</small><h2>" +
    esc(h.nombre) +
    "</h2><p>" +
    esc(h.funcion) +
    "</p>" +
    accionPrincipal(h) +
    '</div><div class="papel"><small>Primera prueba</small><p>' +
    esc(h.prueba) +
    "</p><b>" +
    esc(h.editor) +
    "</b></div>";
  $("#portada").hidden = vista !== "catalogo";
  $("#heading").textContent =
    vista === "catalogo"
      ? "Catálogo de herramientas"
      : vista === "novedades"
        ? "Lanzamientos verificados"
        : "Para mí";
  document
    .querySelectorAll("[data-view]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.view === vista)),
    );
  const base =
    vista === "guardadas"
      ? items.filter((h) => favoritos.has(h.id))
      : vista === "novedades"
        ? items
            .filter((h) => h.novedad)
            .sort((a, b) => b.novedad.fecha.localeCompare(a.novedad.fecha))
        : items;
  const tipos = ["Todas","Código abierto", ...new Set(base.map((x) => x.tipo))];
  if (!tipos.includes(tema)) tema = "Todas";
  $("#filtros").innerHTML = tipos
    .map(
      (t) =>
        '<button data-tema="' +
        esc(t) +
        '" aria-pressed="' +
        (t === tema) +
        '">' +
        esc(t) +
        "</button>",
    )
    .join("");
  const q = txt($("#buscar").value.trim()),
    rows = base.filter(
      (h) =>
        (tema === "Todas" || tema === h.tipo || (tema==="Código abierto" && Object.hasOwn(jjLicencias,h.id))) &&
        (!q ||
          txt(
            [h.nombre, h.tipo, h.editor, h.funcion, h.prueba, jjLicencias[h.id]?"código abierto software libre open source "+jjLicencias[h.id]:""].join(" "),
          ).includes(q)),
    );
  $("#estado").textContent =
    rows.length +
    " de " +
    items.length +
    " herramientas" +
    (aviso ? " · " + aviso : "");
  const groups = new Map();
  for (const x of rows) {
    const d = vista === "novedades" ? x.novedad.fecha : x.incorporada;
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(x);
  }
  $("#lista").innerHTML =
    Array.from(
      groups,
      ([d, list]) =>
        '<section class="grupo"><h3 class="fecha">' +
        (vista === "novedades"
          ? "Lanzamiento"
          : d === "2026-12-13"
            ? "Selección inicial"
            : "Incorporadas") +
        " · " +
        esc(fecha(d)) +
        '</h3><div class="grid">' +
        list.map(ficha).join("") +
        "</div></section>",
    ).join("") ||
    "<p>" +
      (vista === "guardadas" && !base.length
        ? "Marca «Me sirve» en una ficha para guardarla en este navegador."
        : "No hay coincidencias con estos filtros.") +
      "</p>";
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.demo || b.dataset.tutorial) { reproducir(b,b.dataset.demo || b.dataset.tutorial,Boolean(b.dataset.tutorial));return; }
  if (b.dataset.id) {
    const id = b.dataset.id;
    if (favoritos.has(id)) favoritos.delete(id);
    else favoritos.add(id);
    try {
      localStorage.setItem(
        "senal.mis-herramientas",
        JSON.stringify([...favoritos]),
      );
    } catch {}
  } else if (b.dataset.tema) tema = b.dataset.tema;
  else if (b.dataset.view) {
    vista = b.dataset.view;
    tema = "Todas";
    $("#buscar").value = "";
  } else return;
  render();
  const attr = b.dataset.id
    ? "data-id"
    : b.dataset.tema
      ? "data-tema"
      : "data-view";
  [...document.querySelectorAll("[" + attr + "]")]
    .find((x) => x.getAttribute(attr) === b.getAttribute(attr))
    ?.focus({ preventScroll: true });
});
$("#buscar").addEventListener("input", render);
async function cargar(url) {
  const r = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error("Fuente no disponible");
  return validar(await r.json());
}
async function inicio() {
  try { recursos = JSON.parse($("#medios-iniciales").textContent); } catch {}
  let inicial = [];
  let guardado = [];
  try { inicial = validar(JSON.parse($("#seleccion-inicial").textContent)); } catch {}
  try { guardado = validar(JSON.parse(localStorage.getItem("senal.catalogo-diario") || "null")); } catch {}
  const conocidos = new Map(inicial.map(h => [h.id,h]));
  for (const h of guardado) if (!conocidos.has(h.id) || h.incorporada > conocidos.get(h.id).incorporada) conocidos.set(h.id,h);
  items = [...conocidos.values()].sort((a,b) => b.incorporada.localeCompare(a.incorporada));
  if (items.length) {
    render();
    const target=location.hash.slice(1);
    if (target.startsWith("herr-")) document.getElementById(target)?.scrollIntoView();
  }
  const refrescarMedios = (async () => {
    try {
      const response = await fetch("catalogo-medios.json", {cache:"no-cache",signal:AbortSignal.timeout(3500)});
      if(response.ok) recursos = await response.json();
    } catch {}
  })();
  try {
    items = await cargar("catalogo.json").catch(()=>cargar(feed));
    try {
      localStorage.setItem("senal.catalogo-diario", JSON.stringify(items));
    } catch {}
  } catch {
    aviso = "Mostrando la última copia disponible";
  }
  await refrescarMedios;
  if (items.length) {
    if (!$("#lista").querySelector("video,iframe")) render();
  } else
    $("#estado").textContent =
      "El catálogo no se pudo cargar. Vuelve a abrir la página.";
}
inicio();

