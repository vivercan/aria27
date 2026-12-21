import type { SupabaseClient } from "@supabase/supabase-js";
import { dateRangeSchema, type DateRange, type SyncRun } from "@/lib/aurora/attendance";

const transientCodes = new Set(["40001", "40P01", "53300", "57014", "08006", "PGRST000", "PGRST001", "PGRST002", "SYNC_UNAVAILABLE"]);
export function shouldRetry(code: string, attempt: number) { return attempt < 3 && transientCodes.has(code); }
export function retryDelay(attempt: number) { return Math.min(8000, 500 * 2 ** (attempt - 1)); }

export async function ariaSync(db: SupabaseClient, tenantId: string, input: DateRange,
  sleep: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const range = dateRangeSchema.parse(input);
  const start = await db.from("aurora_sync_runs").insert({ tenant_id: tenantId, date_from: range.from, date_to: range.to }).select("id").single();
  if (start.error || !start.data) throw new Error("No fue posible iniciar el registro de sincronización.");
  const runId = start.data.id as string;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { error: attemptError } = await db.from("aurora_sync_runs").update({ attempt }).eq("id", runId).eq("tenant_id", tenantId);
    if (attemptError) throw new Error("No fue posible registrar el intento de sincronización.");
    const { data, error } = await Promise.resolve(db.rpc("aurora_sync_attendance", { p_tenant: tenantId, p_run: runId }))
      .catch(() => ({ data: null, error: { code: "SYNC_UNAVAILABLE" } }));
    if (!error && data) return data as SyncRun;
    const code = error?.code || "SYNC_UNAVAILABLE";
    if (shouldRetry(code, attempt)) { await sleep(retryDelay(attempt)); continue; }
    const failedAt = new Date().toISOString();
    const results = await Promise.all([
      db.from("aurora_sync_runs").update({ status: "failed", error_code: code, finished_at: failedAt }).eq("id", runId).eq("tenant_id", tenantId),
      db.from("aurora_integration_settings").update({ last_error_code: code, next_retry_at: new Date(Date.now() + 300_000).toISOString() }).eq("tenant_id", tenantId),
    ]);
    console.error("[aria_sync]", { runId, code, attempt, logSaved: results.every(r => !r.error) });
    throw new Error("No se completó la sincronización. Revisa el registro e intenta nuevamente.");
  }
  throw new Error("Sincronización interrumpida.");
}
