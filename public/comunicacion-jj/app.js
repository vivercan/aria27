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
  '<a href="' +
  esc(url) +
  '" target="_blank" rel="noopener noreferrer">' +
  esc(label) +
  "</a>";
function accionPrincipal(h) {
  if (h.id === "skill-creator" || h.id === "xlsx") {
    return '<a href="descargas/' + h.id + '.zip" download>Descargar ZIP</a>';
  }
  return enlace(h.url, h.accion);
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
function ficha(h) {
  const n = h.novedad,
    guardada = favoritos.has(h.id);
  return (
    '<article><div class="datos"><small>' +
    esc(h.tipo) +
    "</small><span>" +
    esc(h.editor) +
    "</span></div><h3>" +
    esc(h.nombre) +
    "</h3><p>" +
    esc(h.funcion) +
    '</p><div class="prueba"><b>Primera prueba</b><p>' +
    esc(h.prueba) +
    "</p></div>" +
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
    "</button></div></article>"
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
      ? "Archivo de herramientas"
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
  const tipos = ["Todas", ...new Set(base.map((x) => x.tipo))];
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
        (tema === "Todas" || tema === h.tipo) &&
        (!q ||
          txt(
            [h.nombre, h.tipo, h.editor, h.funcion, h.prueba].join(" "),
          ).includes(q)),
    );
  $("#estado").textContent =
    rows.length +
    " de " +
    items.length +
    " herramientas · Última incorporación: " +
    fecha(h.incorporada) +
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
  try {
    items = validar(
      JSON.parse(localStorage.getItem("senal.catalogo-diario") || "null"),
    );
    render();
  } catch {}
  if (!items.length)
    try {
      items = validar(JSON.parse($("#seleccion-inicial").textContent));
      render();
    } catch {}
  try {
    items = await cargar(feed);
    try {
      localStorage.setItem("senal.catalogo-diario", JSON.stringify(items));
    } catch {}
  } catch {
    aviso = "Mostrando la última copia disponible";
  }
  if (items.length) render();
  else
    $("#estado").textContent =
      "El catálogo no se pudo cargar. Vuelve a abrir la página.";
}
inicio();
