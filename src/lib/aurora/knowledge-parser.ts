import { load } from "cheerio";
export type LegalEntry = { title: string; kind: "ley" | "reglamento"; pdf: string; word: string; source: string; changeLabel: string; changeDate: string; hr: boolean };
export type StateEntry = { name: string; legislation: string; gazette: string };
export const DIPUTADOS = "https://www.diputados.gob.mx/LeyesBiblio/";
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const related = /trabajo|trabajadores|seguro social|seguridad social|vivienda para los trabajadores|datos personales|discriminaci[oó]n|inclusi[oó]n|constituci[oó]n|personas con discapacidad|igualdad|infonavit|salarios|capacitaci[oó]n/i;
export function officialUrl(value: string, base: string, host?: string) {
  try { const u = new URL(value, base); if (!["https:", "http:"].includes(u.protocol) || (host && u.hostname !== host)) return ""; return u.href; } catch { return ""; }
}
export function parseLegalCatalog(html: string, kind: LegalEntry["kind"]): LegalEntry[] {
  const $ = load(html), items: LegalEntry[] = [];
  $("tr").each((_, row) => {
    const cells = $(row).children("td"); if (cells.length < 4) return;
    const anchors = $(row).find("a[href]").toArray();
    const pdfAnchor = anchors.find(a => /\.pdf$/i.test($(a).attr("href") || "") && !/pdf_mov/.test($(a).attr("href") || ""));
    if (!pdfAnchor) return;
    const pdf = officialUrl($(pdfAnchor).attr("href")!, DIPUTADOS, "www.diputados.gob.mx"); if (!pdf) return;
    const wordAnchor = anchors.find(a => /\.docx?$/i.test($(a).attr("href") || ""));
    const firstLink = cells.eq(1).find("a").first();
    const fullTitle = clean(cells.eq(1).text());
    const title = (kind === "ley" && firstLink.text() ? clean(firstLink.text()) : fullTitle.split(/Original\s+DOF|Reformas?\s+DOF|Cantidades\s+DOF/i)[0].trim());
    if (!title || title.length > 1200) return;
    const changeLabel = kind === "ley" ? clean(cells.eq(2).text()) : clean(fullTitle.slice(title.length) + " " + cells.eq(2).text());
    const dates = [...changeLabel.matchAll(/(\d{2})\/(\d{2})\/(\d{4})/g)].map(m => `${m[3]}-${m[2]}-${m[1]}`).sort();
    items.push({ title, kind, pdf, word: wordAnchor ? officialUrl($(wordAnchor).attr("href")!, DIPUTADOS, "www.diputados.gob.mx") : "", source: firstLink.attr("href") ? officialUrl(firstLink.attr("href")!, DIPUTADOS, "www.diputados.gob.mx") : DIPUTADOS + "regla.htm", changeLabel, changeDate: dates.at(-1) || "", hr: related.test(title) });
  });
  return [...new Map(items.map(item => [item.pdf, item])).values()];
}
export function parseStateCatalog(html: string): StateEntry[] {
  const $ = load(html), items: StateEntry[] = [];
  $("tr").each((_, row) => { const cells = $(row).children("td"); if (cells.length !== 5) return; const name = clean(cells.eq(2).text()); if (!/^\d{1,2}$/.test(clean(cells.eq(0).text())) || !name) return; const legislation = cells.eq(3).find("a[href]").first().attr("href"), gazette = cells.eq(4).find("a[href]").first().attr("href"); if (legislation && gazette) items.push({ name, legislation: officialUrl(legislation, DIPUTADOS), gazette: officialUrl(gazette, DIPUTADOS) }); });
  return items;
}
export type NewsEntry = { title: string; summary: string; date: string; url: string; source: string; type: string };
export function parseImssNews(html: string): NewsEntry[] {
  const $ = load(html), items: NewsEntry[] = [];
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") || "";
    const url = officialUrl(href, "https://www.imss.gob.mx", "www.imss.gob.mx");
    // The source sometimes nests an encoded absolute URL inside a relative path.
    // Only expose a canonical article path; do not invent a repaired destination.
    if (!url || !/^\/prensa\/archivo\/\d{6}\/\d+\/?$/.test(new URL(url).pathname)) return;
    const title = clean($(a).text());
    if (title.length < 25 || !related.test(title)) return;
    const context = $(a).closest(".views-row, article");
    const dateValue = context.find("time").attr("datetime") || "";
    const date = /^\d{4}-\d{2}-\d{2}/.test(dateValue) ? dateValue.slice(0, 10) : "";
    items.push({ title, summary: "Comunicado del IMSS. Consulta su contenido y alcance en la fuente.", date, url, source: "IMSS", type: "Comunicado" });
  });
  return [...new Map(items.map(item => [item.url, item])).values()].slice(0, 15);
}
