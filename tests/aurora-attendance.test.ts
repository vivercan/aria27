import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dateRangeSchema, incrementalRange, mexicoDate } from "@/lib/aurora/attendance";
import { ariaSync } from "@/workers/aria_sync";

function mockDb(replies: unknown[]) {
  const queries: { table: string; value?: unknown }[] = [];
  const rpc = vi.fn(); replies.forEach(value => rpc.mockResolvedValueOnce(value));
  const db = { rpc, from: (table: string) => {
    const q = { table, value: undefined as unknown }; queries.push(q);
    const chain = { insert: (v: unknown) => { q.value = v; return chain; }, update: (v: unknown) => { q.value = v; return chain; }, select: () => chain, eq: () => chain,
      single: async () => ({ data: { id: "run-1" }, error: null }),
      then: (resolve: (v: unknown) => void) => resolve({ error: null }) };
    return chain;
  } };
  return { db: db as unknown as SupabaseClient, queries, rpc };
}
describe("Rangos de sincronización ARIA", () => {
  it("acepta hasta 31 días e impide rangos inversos o imposibles", () => {
    expect(dateRangeSchema.safeParse({ from: "2026-12-01", to: "2026-12-31" }).success).toBe(true);
    for (const range of [{ from: "2026-12-01", to: "2027-01-01" }, { from: "2026-12-21", to: "2026-12-20" }, { from: "2026-02-30", to: "2026-03-01" }]) expect(dateRangeSchema.safeParse(range).success).toBe(false);
  });
  it("usa el día de México cuando UTC ya cambió de día", () => {
    expect(mexicoDate(new Date("2026-12-22T02:00:00Z"))).toBe("2026-12-21");
    expect(incrementalRange(null, new Date("2026-12-22T02:00:00Z"))).toEqual({ from: "2026-12-19", to: "2026-12-21" });
  });
  it("relee dos días para salidas tardías y limita interrupciones largas", () => {
    expect(incrementalRange("2026-12-20T15:00:00Z", new Date("2026-12-21T18:00:00Z"))).toEqual({ from: "2026-12-18", to: "2026-12-21" });
    expect(incrementalRange("2026-01-01T12:00:00Z", new Date("2026-12-21T18:00:00Z"))).toEqual({ from: "2026-11-21", to: "2026-12-21" });
  });
});
describe("Worker aria_sync", () => {
  it("valida el rango antes de tocar la base", async () => {
    const { db, rpc, queries } = mockDb([]);
    await expect(ariaSync(db, "tenant", { from: "2026-12-21", to: "2026-01-01" })).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled(); expect(queries).toHaveLength(0);
  });
  it("reintenta fallos transitorios con la misma ejecución y backoff", async () => {
    const result = { id: "run-1", status: "success", inserted: 1 };
    const { db, rpc } = mockDb([{ error: { code: "40001" } }, { error: { code: "40P01" } }, { data: result, error: null }]);
    const sleep = vi.fn(async () => {});
    expect(await ariaSync(db, "tenant", { from: "2026-12-21", to: "2026-12-21" }, sleep)).toEqual(result);
    expect(rpc.mock.calls).toEqual(Array(3).fill(["aurora_sync_attendance", { p_tenant: "tenant", p_run: "run-1" }]));
    expect(sleep.mock.calls).toEqual([[500], [1000]]);
  });
  it("no reintenta permisos ni ignora un fallo permanente", async () => {
    const { db, rpc, queries } = mockDb([{ error: { code: "42501" } }]);
    await expect(ariaSync(db, "tenant", { from: "2026-12-21", to: "2026-12-21" })).rejects.toThrow("No se completó");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(queries.some(q => q.table === "aurora_sync_runs" && (q.value as { status?: string })?.status === "failed")).toBe(true);
  });
  it("se detiene tras tres intentos y deja el código del error", async () => {
    const { db, rpc, queries } = mockDb(Array(3).fill({ error: { code: "57014" } }));
    await expect(ariaSync(db, "tenant", { from: "2026-12-21", to: "2026-12-21" }, async () => {})).rejects.toThrow();
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(queries.some(q => (q.value as { error_code?: string })?.error_code === "57014")).toBe(true);
  });
});
