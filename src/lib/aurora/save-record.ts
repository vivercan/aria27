import { auroraRequest } from "./client";
import type { Resource } from "./schema";

export function sameFields(actual: Record<string, unknown>, expected: Record<string, unknown>): boolean {
  const canonical = (value: unknown): string => JSON.stringify(value, (_key, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);
  return Object.entries(expected).every(([key, value]) => canonical(actual[key]) === canonical(value));
}
/** A failed response is not proof that a write failed. Read the authorized record before retrying. */
export async function saveAuroraRecord<T extends { id: string }>(resource: Resource, values: Record<string, unknown>, requestId: string, row?: { id: string; updated_at: string }) {
  try {
    const result = await auroraRequest<{ item: T }>(`/api/aurora/${resource}${row ? "/" + row.id : ""}`, { method: row ? "PATCH" : "POST", headers: { "X-Aurora-Request-Id": requestId }, body: JSON.stringify(row ? { values, updated_at: row.updated_at } : values) });
    return { ...result, recovered: false };
  } catch (error) {
    try {
      const check = await auroraRequest<{ item: T & Record<string, unknown> }>(`/api/aurora/${resource}?id=${row?.id || requestId}`);
      if (sameFields(check.item, values)) return { item: check.item, recovered: true };
    } catch { /* The status remains uncertain; the same request ID makes a retry safe. */ }
    throw new Error(`${error instanceof Error ? error.message : "No se pudo conectar"}. No se confirmó el guardado. Conserva esta captura y reintenta; se comprobará el mismo registro.`);
  }
}
