import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { verifyAuroraPassword, takeAuroraLoginAttempt } from "@/lib/aurora/access";
import { auroraIntegration } from "@/lib/aurora/attendance-server";
import { dateRangeSchema } from "@/lib/aurora/attendance";
import { readerVendors } from "@/lib/aurora/reader-adapters";
import { ariaSync } from "@/workers/aria_sync";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const password = z.string().min(1).max(256);
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), aria_base_url: z.url().max(300).refine(v => new URL(v).protocol === "https:" && !new URL(v).username && !new URL(v).password), enabled: z.boolean(), auto_sync: z.boolean(), aria_api_key: z.string().min(16).max(4096).optional(), password }).strict(),
  z.object({ action: z.literal("link"), employee_id: z.uuid(), person_id: z.uuid().nullable() }).strict(),
  z.object({ action: z.literal("sync"), range: dateRangeSchema }).strict(),
  z.object({ action: z.literal("reader"), name: z.string().trim().min(1).max(80), vendor: z.enum(readerVendors), model: z.string().trim().max(100), password }).strict(),
  z.object({ action: z.literal("disable_reader"), reader_id: z.uuid(), password }).strict(),
]);

export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  try {
    const db = getSupabaseAdmin(), config = await auroraIntegration(), id = config.tenant_id;
    const results = await Promise.all([
      db.from("employees").select("id,employee_number,full_name,position").order("full_name").limit(1000),
      db.from("aurora_people").select("id,full_name").order("full_name").limit(1000),
      db.from("aurora_employee_links").select("aria_employee_id,aurora_person_id").eq("tenant_id", id),
      db.from("aurora_sync_runs").select("id,date_from,date_to,status,inserted,updated,unchanged,pending,attempt,error_code,started_at,finished_at").eq("tenant_id", id).order("started_at", { ascending: false }).limit(12),
      db.from("aurora_sync_issues").select("aria_attendance_id,reason,last_seen_at", { count: "exact" }).eq("tenant_id", id).is("resolved_at", null).order("last_seen_at", { ascending: false }).limit(50),
      db.from("aurora_biometric_readers").select("id,name,vendor,model,enabled,test_mode,last_received_at").eq("tenant_id", id).order("created_at", { ascending: false }),
    ]);
    const error = results.find(v => v.error)?.error; if (error) return dbError(error);
    const settings = { aria_base_url: config.aria_base_url, enabled: config.enabled, auto_sync: config.auto_sync,
      last_success_at: config.last_success_at, last_error_code: config.last_error_code, next_retry_at: config.next_retry_at, has_api_key: !!config.aria_api_key_id };
    return json({ settings, employees: results[0].data, people: results[1].data, links: results[2].data, runs: results[3].data, issues: results[4].data, pending_total: results[4].count || 0, readers: results[5].data });
  } catch { return json({ error: "La conexión de asistencias todavía no está disponible." }, 503); }
}
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Revisa los datos. El rango máximo es de 31 días." }, 400);
  const input = parsed.data;
  try {
    if ("password" in input) {
      if (!await takeAuroraLoginAttempt("integration-stepup")) return json({ error: "Espera antes de intentar nuevamente." }, 429);
      if (!await verifyAuroraPassword(input.password)) return json({ error: "La contraseña no coincide." }, 401);
    }
    const config = await auroraIntegration(), db = getSupabaseAdmin(), tenant = config.tenant_id;
    if (input.action === "sync") {
      if (!config.enabled) return json({ error: "Activa primero la conexión con ARIA." }, 409);
      return json({ run: await ariaSync(db, tenant, input.range) });
    }
    if (input.action === "link") {
      const { data, error } = await db.rpc("aurora_link_employee", { p_tenant: tenant, p_employee: input.employee_id, p_person: input.person_id });
      if (error) return dbError(error);
      return json({ person_id: data });
    }
    if (input.action === "settings") {
      const { error } = await db.rpc("aurora_configure_aria", { p_tenant: tenant, p_url: input.aria_base_url, p_enabled: input.enabled, p_auto: input.auto_sync, p_key: input.aria_api_key || null });
      return error ? dbError(error) : json({ ok: true });
    }
    if (input.action === "disable_reader") {
      const { data, error } = await db.from("aurora_biometric_readers").update({ enabled: false }).eq("tenant_id", tenant).eq("id", input.reader_id).select("id").maybeSingle();
      return error ? dbError(error) : data ? json({ ok: true }) : json({ error: "Lector no encontrado." }, 404);
    }
    const secret = randomBytes(32).toString("hex");
    const { data, error } = await db.rpc("aurora_create_reader", { p_tenant: tenant, p_name: input.name, p_vendor: input.vendor, p_model: input.model, p_secret: secret });
    if (error) return dbError(error);
    return json({ id: data, secret, webhook_path: `/api/aurora/readers/${data}/events`, test_mode: true }, 201);
  } catch { return json({ error: "No se completó la operación. Revisa el estado de la conexión." }, 503); }
}
