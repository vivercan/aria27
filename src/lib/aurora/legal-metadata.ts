import type { SupabaseClient } from "@supabase/supabase-js";

export type MetadataDocument = { id: string; source_url: string; content_hash: string; full_text: string; fetched_at: string; review_status: string; published_date: string | null; last_amendment: string | null };
type Field = "published_date" | "last_amendment";
export type MetadataEvidence = Partial<Record<Field, { value_date: string; quote: string }>>;
const sources = new Set(["LFT", "LSS", "CPEUM", "LFTSE"].map(law => `https://www.diputados.gob.mx/LeyesBiblio/pdf/${law}.pdf`));
const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** An edition header is evidence; dates in citations or filenames are not. */
export function declaredMetadata(document: MetadataDocument): MetadataEvidence {
  if (!sources.has(document.source_url) || document.review_status !== "no_revisado") return {};
  const header = document.full_text.split("\n\f\n", 1)[0].slice(0, 8000).split(/^[ \t]*art[ií]culo\b/im, 1)[0];
  const result: MetadataEvidence = {};
  const patterns: [Field, RegExp][] = [
    ["published_date", /^[ \t]*(?:Nueva\s+Ley|Constituci[oó]n)\s+publicada\s+en\s+el\s+Diario\s+Oficial\s+de\s+la\s+Federaci[oó]n\s+el\s+(\d{1,2})[oº°]?\s+de\s+([a-z]+)\s+de\s+(\d{4})\b/gim],
    ["last_amendment", /^[ \t]*[uú]ltimas?\s+reformas?(?:\s+publicadas?\s+en)?\s+D\.?O\.?F\.?\s*:?\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/gim],
  ];
  for (const [field, pattern] of patterns) {
    if (document[field]) continue;
    const candidates: { value_date: string; quote: string }[] = [];
    for (const match of header.matchAll(pattern)) {
      const day = Number(match[1]), year = Number(match[3]);
      const month = field === "published_date" ? (match[2].toLowerCase() === "setiembre" ? 9 : months.indexOf(match[2].toLowerCase()) + 1) : Number(match[2]);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (year < 1800 || !month || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) continue;
      const value_date = parsed.toISOString().slice(0, 10);
      if (value_date <= document.fetched_at.slice(0, 10)) candidates.push({ value_date, quote: match[0].trim() });
    }
    if (candidates.length && new Set(candidates.map(candidate => candidate.value_date)).size === 1) result[field] = candidates[0];
  }
  return result;
}

export async function completeDeclaredMetadata(db: SupabaseClient, document: MetadataDocument): Promise<string[]> {
  const evidence = declaredMetadata(document);
  if (!Object.keys(evidence).length) return [];
  const result = await db.rpc("aurora_legal_complete_metadata", { p_document_id: document.id, p_hash: document.content_hash, p_evidence: evidence });
  if (result.error) throw new Error("metadata_completion_failed");
  const values = result.data?.values as Partial<Record<Field, string>> | undefined;
  for (const field of ["published_date", "last_amendment"] as const) if (values?.[field]) document[field] = values[field]!;
  return (result.data?.completed_fields || []) as string[];
}
