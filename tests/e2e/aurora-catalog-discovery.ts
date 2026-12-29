export type LegalCatalogPage<T> = { items: T[]; total: number; next: number | null };
export type CatalogDiscovery<T> = { item: T | null; pages: number; inspected: number; last_offset: number; total: number };
/** Test-only discovery follows the authenticated catalog's cursor, never a presumed first-page match. */
export async function discoverCatalogItem<T>(
 first: LegalCatalogPage<T>,
 matches: (item: T) => boolean,
 fetchPage: (offset: number) => Promise<LegalCatalogPage<T>>,
 maxPages = 20,
): Promise<CatalogDiscovery<T>> {
 if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 100) throw new Error("Invalid catalog discovery page bound");
 let page = first, offset = 0, inspected = 0;
 for (let count = 1; count <= maxPages; count++) {
  if (!Array.isArray(page.items) || page.items.length > 36 || !Number.isInteger(page.total) || page.total < 0)
   throw new Error("Invalid legal catalog page");
  const next = page.next;
  if (next !== null && (!Number.isInteger(next) || next <= offset || next > 100000))
   throw new Error("Invalid or repeated legal catalog cursor");
  inspected += page.items.length;
  const item = page.items.find(matches) ?? null;
  const result = { item, pages: count, inspected, last_offset: offset, total: page.total };
  if (item !== null || next === null) return result;
  if (count === maxPages) throw new Error("Legal catalog discovery exceeded its page bound");
  offset = next;
  page = await fetchPage(offset);
 }
 throw new Error("Legal catalog discovery exceeded its page bound");
}
