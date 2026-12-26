import type { getSupabaseAdmin } from "@/lib/supabase-server";
import type { DossierData } from "./dossier";

/** The existing protocol shows at most 200 of each. Exports refuse a truncated cut. */
export async function loadDossier(db: ReturnType<typeof getSupabaseAdmin>, candidateId: string) {
  const [candidate, studies] = await Promise.all([
    db.from("aurora_candidates").select("*").eq("id", candidateId).maybeSingle(),
    db.from("aurora_evaluations").select("*", { count: "exact" }).eq("candidate_id", candidateId).order("created_at", { ascending: false }).order("id").limit(200),
  ]);
  if (candidate.error || studies.error) return { data: null, error: candidate.error || studies.error };
  if (!candidate.data) return { data: null, error: null };
  const studyIds = (studies.data || []).map(study => study.id);
  const docs = await db.from("aurora_documents").select("id,name,size_bytes,mime_type,updated_at,candidate_id,evaluation_id", { count: "exact" })
    .or(`candidate_id.eq.${candidateId}${studyIds.length ? ",evaluation_id.in.(" + studyIds.join(",") + ")" : ""}`)
    .order("created_at", { ascending: false }).order("id").limit(200);
  if (docs.error) return { data: null, error: docs.error };
  const data: DossierData = { candidate: candidate.data, evaluations: studies.data || [], documents: docs.data || [],
    counts: { evaluations: studies.count ?? -1, documents: docs.count ?? -1 } };
  return { data, error: null };
}
