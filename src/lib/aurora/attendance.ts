import { z } from "zod";

export const dateRangeSchema = z.object({ from: z.iso.date(), to: z.iso.date() }).strict()
  .refine(v => v.from <= v.to && Date.parse(v.to) - Date.parse(v.from) <= 30 * 86_400_000,
    { message: "Elige un rango de hasta 31 días." });
export type DateRange = z.infer<typeof dateRangeSchema>;
export function mexicoDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function incrementalRange(lastSuccess: string | null, now = new Date()): DateRange {
  const today = mexicoDate(now);
  const end = Date.parse(today);
  const previous = lastSuccess ? Date.parse(mexicoDate(new Date(lastSuccess))) : end;
  // Re-read two days for late exits; long outages are bounded to 31 days.
  const start = Math.max(end - 30 * 86_400_000, Math.min(end, previous) - 2 * 86_400_000);
  return { from: new Date(start).toISOString().slice(0, 10), to: today };
}
export const issueLabels: Record<string, string> = {
  employee_not_linked: "Falta vincular al empleado",
  missing_entry: "ARIA no tiene hora de entrada",
  manual_entry_conflict: "Ya existe una jornada registrada en Aurora",
  manual_edit_conflict: "Hay una corrección manual que requiere revisión",
};
export type SyncRun = {
  id: string; date_from: string; date_to: string; status: "running" | "success" | "failed";
  inserted: number; updated: number; unchanged: number; pending: number;
  attempt: number; error_code: string | null; started_at: string; finished_at: string | null;
};
export type AttendanceDashboard = {
  settings: { aria_base_url: string; enabled: boolean; auto_sync: boolean; has_api_key: boolean; last_success_at: string | null; last_error_code: string | null; next_retry_at: string | null };
  employees: { id: string; employee_number: string; full_name: string; position: string | null }[];
  people: { id: string; full_name: string }[];
  links: { aria_employee_id: string; aurora_person_id: string }[];
  runs: SyncRun[];
  issues: { aria_attendance_id: string; reason: string; last_seen_at: string }[];
  pending_total: number;
  readers: { id: string; name: string; vendor: string; model: string; enabled: boolean; test_mode: boolean; last_received_at: string | null }[];
};
