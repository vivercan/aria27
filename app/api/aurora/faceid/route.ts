import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { verifyAuroraPassword, takeAuroraLoginAttempt } from "@/lib/aurora/access";
import { auroraIntegration } from "@/lib/aurora/attendance-server";
import { faceIDSettings } from "@/lib/aurora/faceid";
import { boundedFaceIDBody, FaceIDError, faceIDKey, probeFaceID } from "@/lib/aurora/faceid-server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  try {
    const { tenant_id } = await auroraIntegration(), db = getSupabaseAdmin();
    const { data, error } = await db.from("aurora_faceid_settings").select("secret_id,enabled,verified_at").eq("tenant_id", tenant_id).maybeSingle();
    if (error) return dbError(error);
    const employees = req.nextUrl.searchParams.get("employees") === "1"
      ? await db.from("employees").select("id,full_name,employee_number").eq("status", "ACTIVO").order("full_name").limit(1000)
      : { data: [], error: null };
    if (employees.error) return dbError(employees.error);
    return json({ settings: { configured: !!data?.secret_id, enabled: !!data?.enabled, verified_at: data?.verified_at || null }, employees: employees.data });
  } catch { return json({ error: "La conexión facial protegida todavía no está disponible." }, 503); }
}
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  try {
    const bytes = await boundedFaceIDBody(req, 4096);
    const parsed = faceIDSettings.safeParse(JSON.parse(bytes.toString("utf8")));
    if (!parsed.success) return json({ error: "Revisa la configuración facial." }, 400);
    const input = parsed.data;
    if (!await takeAuroraLoginAttempt("faceid-stepup")) return json({ error: "Espera antes de intentar nuevamente." }, 429);
    if (!await verifyAuroraPassword(input.password)) return json({ error: "La contraseña no coincide." }, 401);
    const { tenant_id } = await auroraIntegration(), db = getSupabaseAdmin();
    if (input.action === "configure") {
      await probeFaceID(input.key);
      const { error } = await db.rpc("aurora_configure_faceid", { p_tenant: tenant_id, p_key: input.key });
      return error ? dbError(error) : json({ ok: true });
    }
    if (input.enabled) await probeFaceID(await faceIDKey(tenant_id));
    const { error } = await db.rpc("aurora_set_faceid_enabled", { p_tenant: tenant_id, p_enabled: input.enabled });
    return error ? dbError(error) : json({ ok: true, enabled: input.enabled });
  } catch (error) {
    if (error instanceof FaceIDError) return json({ error: error.message }, error.status);
    if (error instanceof SyntaxError) return json({ error: "Revisa la configuración facial." }, 400);
    return json({ error: "No se pudo guardar la conexión facial." }, 503);
  }
}
