import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { mailConnection } from "@/lib/aurora/mail-server";
import { loadDossier } from "@/lib/aurora/dossier-server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const id = z.uuid().safeParse(req.nextUrl.searchParams.get("candidate_id"));
  if (!id.success) return json({ error: "Selecciona un candidato" }, 400);
  const db = getSupabaseAdmin();
  const [dossier, communications] = await Promise.all([
    loadDossier(db, id.data),
    db.from("aurora_communications").select("*", { count: "exact" }).eq("candidate_id", id.data).order("created_at", { ascending: false }).limit(50),
  ]);
  if (dossier.error || communications.error) return dbError(dossier.error || communications.error);
  if (!dossier.data) return json({ error: "No se encontró al candidato" }, 404);
  return json({ ...dossier.data, communications: communications.data, counts: { ...dossier.data.counts, communications: communications.count }, connection: mailConnection() });
}
