import seleccion from "./seleccion.json";

export const herramientas = seleccion;
export type Herramienta = (typeof seleccion)[number];
export const tipos = [...new Set(seleccion.map((h) => h.tipo))];

export type Novedad = {
  id: string;
  version: string;
  fecha: string;
  cambio: string;
  enlace: string;
};
export const verificadas: Novedad[] = [
  {
    id: "freehand",
    version: "v0.1.3 · preliminar",
    fecha: "2026-12-06",
    cambio:
      "Esta versión preliminar añadió configuraciones para conectar proveedores como Azure OpenAI o Amazon Bedrock. Permite probar un mismo encargo con la infraestructura que ya utilizas.",
    enlace: "https://github.com/microsoft/FreeHand/releases/tag/v0.1.3",
  },
  {
    id: "playwright",
    version: "v0.0.87",
    fecha: "2026-12-10",
    cambio:
      "Ahora identifica qué cambió en una página después de un clic. Sirve para comprobar si un formulario realmente pasó al siguiente estado.",
    enlace: "https://github.com/microsoft/playwright-mcp/releases/tag/v0.0.87",
  },
  {
    id: "agents",
    version: "v0.27.0",
    fecha: "2026-12-09",
    cambio:
      "Los eventos de inicio y fin de una herramienta en tiempo real incluyen el identificador de llamada. Puedes unir ambos registros al revisar una respuesta del agente.",
    enlace:
      "https://github.com/openai/openai-agents-python/releases/tag/v0.27.0",
  },
  {
    id: "docling",
    version: "v2.157.0",
    fecha: "2026-12-08",
    cambio:
      "Incorpora un clasificador para identificar campos de formularios. Es una mejora que vale la pena probar con los distintos formatos de confirmación de tarifa.",
    enlace: "https://github.com/docling-project/docling/releases/tag/v2.157.0",
  },
  {
    id: "skills",
    version: "v1.10.0",
    fecha: "2026-12-02",
    cambio:
      "La API permite buscar skills y consultar cuáles están instaladas. Puedes usarla para armar un inventario de las habilidades de tu equipo.",
    enlace: "https://github.com/vercel-labs/skills/releases/tag/v1.10.0",
  },
];

type Release = {
  draft: boolean;
  prerelease: boolean;
  tag_name: string;
  html_url: string;
  body: string;
  published_at: string;
};
const temasPracticos: Record<string, RegExp> = {
  freehand: /model selection|cloud service|workspace|model provider/i,
  playwright: /snapshot|accessibility|trace|session|recording|form/i,
  agents: /handoff|tool call|voice|session|workflow|realtime|connector/i,
  docling: /form field|classifier|tables?|OCR|PDF|spreadsheets?|xlsx/i,
  skills:
    /skill search|find skills|discover.+skills|installed skill|skill selectors/i,
  spec: /integration|agent support|specification|workflow|checklist/i,
};

// Sólo cambios de funcionalidad del editor, nunca el título general de una noticia.
function cambioAplicable(texto: string, tema: RegExp) {
  let seccion = "";
  for (const linea of texto.split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(linea)) {
      seccion = linea;
      continue;
    }
    if (!/^\s*[-*]\s/.test(linea)) continue;
    const cambio = linea.replace(/^\s*[-*]\s*/, "");
    const funcionalidad =
      /^feat(?:ure)?[( :]/i.test(cambio) ||
      /highlights|new features|\bfeatures?\b/i.test(seccion);
    if (
      !funcionalidad ||
      /^(?:fix|docs?|chore|tests?|refactor|deps|perf|ci)(?:[:(])/i.test(
        cambio,
      ) ||
      /deprecat|dependenc|bump version|\btips?\b|\btypos?\b|release notes|community integrations (?:catalog|directory)|\b(?:print|display|rename|reword)\b.{0,40}\b(?:hint|message|name|warning|notice)\b/i.test(
        cambio,
      )
    )
      continue;
    const limpio = cambio
      .split(/\(\[|\s\(#\d/)[0]
      .replace(/[*`]/g, "")
      .replace(/^feat(?:\([^)]*\))?:\s*/i, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim();
    if (
      tema.test(limpio) &&
      limpio.length >= 16 &&
      /\b(add|enable|support|connect|extract|detect|export|import|search|evaluate|compare|convert|generate|simulate|resume|choose|capture|record|expose|introduce|allow|integrate|transcribe|classify|automate|see what changed)\b/i.test(
        limpio,
      )
    )
      return limpio.split(/(?<=[.!?])\s/)[0].slice(0, 260);
  }
  return null;
}

export async function novedadesDe(h: Herramienta): Promise<Novedad[]> {
  const r = await fetch(
    `https://api.github.com/repos/${h.repo}/releases?per_page=8`,
    { signal: AbortSignal.timeout(8000) },
  );
  if (!r.ok) throw new Error("Fuente no disponible");
  const releases: Release[] = await r.json();
  const ahora = Date.now();
  for (const v of releases) {
    const edad = ahora - Date.parse(v.published_at);
    if (
      !Number.isFinite(edad) ||
      edad < 0 ||
      edad > 45 * 86400000 ||
      v.draft ||
      v.prerelease ||
      !v.html_url.startsWith(`https://github.com/${h.repo}/releases/tag/`)
    )
      continue;
    const curada = verificadas.find((n) => n.enlace === v.html_url);
    if (curada) return [curada];
    const cambio = cambioAplicable(v.body || "", temasPracticos[h.id]);
    if (cambio)
      return [
        {
          id: h.id,
          fecha: v.published_at.slice(0, 10),
          version: v.tag_name,
          cambio,
          enlace: v.html_url,
        },
      ];
  }
  return [];
}

export function recientes(extra: Novedad[], ahora = Date.now()) {
  const unicas = new Map<string, Novedad>();
  for (const n of [...verificadas, ...extra]) {
    const edad = ahora - Date.parse(n.fecha);
    if (edad < 0 || edad > 45 * 86400000) continue;
    if (!unicas.has(n.enlace)) unicas.set(n.enlace, n);
  }
  return [...unicas.values()].sort((a, b) => b.fecha.localeCompare(a.fecha));
}
