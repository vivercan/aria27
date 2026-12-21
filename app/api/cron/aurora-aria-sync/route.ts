import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { auroraIntegration } from "@/lib/aurora/attendance-server";
import { incrementalRange } from "@/lib/aurora/attendance";
import { json } from "@/lib/aurora/server";
import { ariaSync } from "@/workers/aria_sync";
export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(req.headers.get("authorization") || ""), expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) return json({ error: "No autorizado" }, 401);
  try {
    const config = await auroraIntegration();
    if (!config.enabled || !config.auto_sync) return json({ skipped: "disabled" });
    if (config.next_retry_at && Date.parse(config.next_retry_at) > Date.now()) return json({ skipped: "backoff" });
    return json({ run: await ariaSync(getSupabaseAdmin(), config.tenant_id, incrementalRange(config.last_success_at)) });
  } catch { return json({ error: "Falló la sincronización. Revisa el registro de Aurora." }, 503); }
}
