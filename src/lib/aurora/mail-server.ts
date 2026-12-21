import { Resend } from "resend";
import { RESEND_FROM } from "@/lib/email-config";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { validateSelection, type SelectedDocument, type ProtocolRecord } from "./protocol";

export function mailConnection() {
  const address = RESEND_FROM.match(/<([^<>]+)>/)?.[1] || RESEND_FROM;
  return { configured: !!process.env.RESEND_API_KEY, paused: process.env.E2E_TEST_OVERRIDE_ENABLED === "true", from: `Aurora RH <${address}>` };
}
// Aurora never redirects private dossiers to the shared ARIA test recipient.
export function auroraMailer() { return new Resend(process.env.RESEND_API_KEY); }
export async function loadMailSelection(candidateId: string, documentIds: string[], evaluationIds: string[]) {
  const db = getSupabaseAdmin();
  const [docResult, evaluationResult] = await Promise.all([
    documentIds.length ? db.from("aurora_documents").select("id,name,size_bytes,mime_type,updated_at,candidate_id,evaluation_id,storage_path").in("id", documentIds) : Promise.resolve({ data: [], error: null }),
    evaluationIds.length ? db.from("aurora_evaluations").select("*").in("id", evaluationIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (docResult.error || evaluationResult.error) throw new Error("No fue posible consultar la selección");
  const docs = (docResult.data || []) as SelectedDocument[];
  const relatedIds = [...new Set(docs.flatMap(d => d.evaluation_id ? [d.evaluation_id] : []))];
  const related = relatedIds.length ? await db.from("aurora_evaluations").select("id,candidate_id").in("id", relatedIds) : { data: [], error: null };
  if (related.error) throw new Error("No fue posible validar los documentos");
  validateSelection(candidateId, documentIds, docs, (related.data || []) as ProtocolRecord[]);
  return { docs, evaluations: (evaluationResult.data || []) as ProtocolRecord[] };
}
