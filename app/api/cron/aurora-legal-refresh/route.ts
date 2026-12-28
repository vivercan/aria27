import { NextRequest, NextResponse } from "next/server";
import { cronAutorizado } from "@/lib/cron-auth";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { runLegalRefresh } from "@/lib/aurora/legal-refresh";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: NextRequest) {
  if (!cronAutorizado(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const trigger = request.nextUrl.searchParams.get("trigger") === "manual" ? "manual" : "schedule";
    return NextResponse.json(await runLegalRefresh(getSupabaseAdmin(), { trigger }), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "La revisión no pudo completar este bloque. Consulte el tablero de fuentes y el siguiente intento programado." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
