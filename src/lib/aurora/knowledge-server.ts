import { unstable_cache } from "next/cache";
import snapshot from "./knowledge-snapshot.json";
import { DIPUTADOS, parseLegalCatalog, parseStateCatalog, parseImssNews, type LegalEntry } from "./knowledge-parser";
import { curatedNews, newsReviewedOn } from "./news-curated";
async function readOfficial(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: { "Accept": "text/html" } });
  if (!response.ok) throw new Error("source_unavailable");
  const bytes = await response.arrayBuffer(); if (bytes.byteLength > 2_000_000) throw new Error("source_too_large");
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}
export const getKnowledge = unstable_cache(async () => {
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit" }).format(new Date()).replace(/\D/g, "");
  const results = await Promise.allSettled([
    readOfficial(DIPUTADOS + "index.htm").then(h => parseLegalCatalog(h, "ley")),
    readOfficial(DIPUTADOS + "regla.htm").then(h => parseLegalCatalog(h, "reglamento")),
    readOfficial(DIPUTADOS + "gobiernos.htm").then(parseStateCatalog),
    readOfficial("https://www.imss.gob.mx/prensa/archivo/" + month).then(parseImssNews),
  ]);
  const lawsOk = results[0].status === "fulfilled" && results[0].value.length > 200;
  const rulesOk = results[1].status === "fulfilled" && results[1].value.length > 50;
  const statesOk = results[2].status === "fulfilled" && results[2].value.length === 32;
  const newsOk = results[3].status === "fulfilled" && results[3].value.length > 0;
  const entries = [...(lawsOk && results[0].status === "fulfilled" ? results[0].value : snapshot.entries.filter(e => e.kind === "ley")), ...(rulesOk && results[1].status === "fulfilled" ? results[1].value : snapshot.entries.filter(e => e.kind === "reglamento"))] as LegalEntry[];
  return { entries, states: statesOk && results[2].status === "fulfilled" ? results[2].value : snapshot.states, news: newsOk && results[3].status === "fulfilled" ? [...new Map([...results[3].value, ...curatedNews].map(item => [item.url, item])).values()] : curatedNews, checked_at: new Date().toISOString(), snapshot_on: snapshot.checked_on, news_reviewed_on: newsReviewedOn, live: { laws: lawsOk, rules: rulesOk, states: statesOk, news: newsOk } };
}, ["aurora-official-knowledge-v1"], { revalidate: 3600 });
