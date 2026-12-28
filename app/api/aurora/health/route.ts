import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { canManageAurora } from "@/lib/aurora/scope";
import { requireAurora, json } from "@/lib/aurora/server";
import { ageState, type AuroraHealthResult } from "@/lib/aurora/health";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const db = getSupabaseAdmin();
  const [documents, sources, refresh, scheduled] = await Promise.all([
    db.from("legal_documents").select("id", { count: "exact", head: true }),
    db.from("legal_sources").select("id", { count: "exact", head: true }),
    db.from("legal_refresh_runs").select("status,finished_at").neq("trigger", "quality").order("started_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("legal_refresh_runs").select("finished_at").eq("trigger", "schedule").in("status", ["success", "partial"]).order("started_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const result: AuroraHealthResult = {
    checked_at: new Date().toISOString(),
    app: { status: documents.error ? "error" : "ok", version: (process.env.VERCEL_GIT_COMMIT_SHA || "local").slice(0, 12), environment: process.env.VERCEL_ENV || "local" },
    library: { status: documents.error || sources.error || refresh.error || scheduled.error ? "error" : refresh.data?.status === "failed" ? "error" : ["partial", "running", "interrupted"].includes(refresh.data?.status || "") ? "attention" : ageState(refresh.data?.finished_at, 36), documents: documents.count, sources: sources.count, last_refresh: refresh.data?.finished_at || null, last_result: refresh.data?.status || null, scheduled_observed: !scheduled.error && ageState(scheduled.data?.finished_at, 36) === "ok", scheduled_status: scheduled.error ? "error" : ageState(scheduled.data?.finished_at, 36) },
  };
  if (canManageAurora(auth.role)) {
    const columns = "status,started_at,completed_at,verified_count,item_count,table_count,file_count,restore_verified_at";
    const [latest, complete, restored] = await Promise.all([
      db.from("aurora_backup_runs").select(columns).order("started_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("aurora_backup_runs").select(columns).eq("status", "complete").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("aurora_backup_runs").select("restore_verified_at").not("restore_verified_at", "is", null).order("restore_verified_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const last = latest.data;
    result.backup = { status: latest.error || complete.error || restored.error ? "error" : last?.status === "partial" ? "attention" : ageState(complete.data?.started_at, 36), snapshot_at: complete.data?.started_at || null, last_completed: complete.data?.completed_at || null, last_attempt: last?.started_at || null, last_result: last?.status || null, verified_items: last?.verified_count || 0, expected_items: last?.item_count || 0, tables: last?.table_count || 0, files: last?.file_count || 0, restore_verified_at: restored.data?.restore_verified_at || null, restore_status: restored.error ? "error" : restored.data?.restore_verified_at ? "ok" : "pending", scope: "Copia lógica privada de tablas de Aurora y archivos de sus dos almacenes. La recuperación completa de la plataforma Supabase se verifica por separado." };
  }
  return json(result);
}
