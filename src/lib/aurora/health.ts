export type HealthState = "ok" | "attention" | "pending" | "error";
export function ageState(date: string | null | undefined, maxHours: number, now = Date.now()): HealthState {
  if (!date) return "pending";
  const time = Date.parse(date);
  if (!Number.isFinite(time) || time > now + 300_000) return "error";
  return now - time > maxHours * 3_600_000 ? "attention" : "ok";
}
export type AuroraHealthResult = {
  checked_at: string;
  app: { status: HealthState; version: string; environment: string };
  library: { status: HealthState; documents: number | null; sources: number | null; last_refresh: string | null; last_result: string | null; scheduled_observed: boolean; scheduled_status?: HealthState };
  backup?: { status: HealthState; snapshot_at?: string | null; last_completed: string | null; last_attempt: string | null; last_result: string | null; verified_items: number; expected_items: number; tables: number; files: number; restore_verified_at: string | null; restore_status?: HealthState; scope: string };
};

/** The collapsed panel must not report healthy while a visible section failed. */
export function healthSummary(result: AuroraHealthResult | null): HealthState | null {
  if (!result) return null;
  const states = [result.app.status, result.library.status, ...(result.backup ? [result.backup.status] : [])];
  return (["error", "attention", "pending", "ok"] as const).find(status => states.includes(status)) || "pending";
}
