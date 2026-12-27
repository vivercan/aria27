import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { json } from "@/lib/aurora/server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(req.headers.get("authorization") || ""), expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) return json({ error: "No autorizado" }, 401);
  const r = await getSupabaseAdmin().from("aurora_sourcing_leads").delete({ count: "exact" }).lte("expires_at", new Date().toISOString());
  return r.error ? json({ error: "No se pudo depurar el registro" }, 503) : json({ deleted: r.count || 0 });
}
