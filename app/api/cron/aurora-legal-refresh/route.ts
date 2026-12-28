import { NextRequest, NextResponse } from "next/server";
import { cronAutorizado } from "@/lib/cron-auth";
import { createLegalRefreshClient } from "@/lib/aurora/legal-refresh-client";
import { runLegalRefresh } from "@/lib/aurora/legal-refresh";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: NextRequest) {
  if (!cronAutorizado(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const trigger = request.nextUrl.searchParams.get("trigger") === "manual" ? "manual" : "schedule";
    const db = createLegalRefreshClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    return NextResponse.json(await runLegalRefresh(db, { trigger }), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "La revisión no pudo completar este bloque. Consulte el tablero de fuentes y el siguiente intento programado." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
