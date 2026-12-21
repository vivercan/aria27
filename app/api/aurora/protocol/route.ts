import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { mailConnection } from "@/lib/aurora/mail-server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const id = z.uuid().safeParse(req.nextUrl.searchParams.get("candidate_id"));
  if (!id.success) return json({ error: "Selecciona un candidato" }, 400);
  const db = getSupabaseAdmin();
  const [candidate, studies, communications] = await Promise.all([
    db.from("aurora_candidates").select("*").eq("id", id.data).maybeSingle(),
    db.from("aurora_evaluations").select("*", { count: "exact" }).eq("candidate_id", id.data).order("created_at", { ascending: false }).limit(200),
    db.from("aurora_communications").select("*", { count: "exact" }).eq("candidate_id", id.data).order("created_at", { ascending: false }).limit(50),
  ]);
  if (candidate.error || studies.error || communications.error) return dbError(candidate.error || studies.error || communications.error);
  if (!candidate.data) return json({ error: "No se encontró al candidato" }, 404);
  const studyIds = (studies.data || []).map(e => e.id);
  const docs = await db.from("aurora_documents").select("id,name,size_bytes,mime_type,updated_at,candidate_id,evaluation_id", { count: "exact" }).or(`candidate_id.eq.${id.data}${studyIds.length ? ",evaluation_id.in.(" + studyIds.join(",") + ")" : ""}`).order("created_at", { ascending: false }).limit(200);
  if (docs.error) return dbError(docs.error);
  return json({ candidate: candidate.data, evaluations: studies.data, documents: docs.data, communications: communications.data, counts: { evaluations: studies.count, documents: docs.count, communications: communications.count }, connection: mailConnection() });
}
