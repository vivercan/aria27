import { NextRequest, NextResponse } from "next/server";
import { cronAutorizado } from "@/lib/cron-auth";
import { createBackupClient, runAuroraBackup } from "@/lib/aurora/backup";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(req: NextRequest) {
  if (!cronAutorizado(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await runAuroraBackup(createBackupClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!), process.env.VERCEL_GIT_COMMIT_SHA), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo completar este bloque. El siguiente intento retoma los puntos verificados." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
