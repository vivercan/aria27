import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { communicationSchema, buildMailText } from "@/lib/aurora/protocol";
import { workspaceSchema } from "@/lib/aurora/workspace";
import { mailConnection, loadMailSelection } from "@/lib/aurora/mail-server";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = communicationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message || "Revisa los datos del correo" }, 400);
  const input = parsed.data, db = getSupabaseAdmin();
  const [candidate, config] = await Promise.all([
    db.from("aurora_candidates").select("*").eq("id", input.candidate_id).maybeSingle(),
    db.from("aurora_workspace_settings").select("data").eq("key", "workspace").single(),
  ]);
  if (candidate.error || config.error) return dbError(candidate.error || config.error);
  if (!candidate.data) return json({ error: "No se encontró al candidato" }, 404);
  try {
    const { docs, evaluations } = await loadMailSelection(input.candidate_id, input.document_ids, input.evaluation_ids);
    const finalText = buildMailText(input, candidate.data, evaluations);
    const settings = workspaceSchema.parse(config.data.data);
    const { data, error } = await db.from("aurora_communications").insert({ ...input, final_text: finalText, attachments: docs.map(({ storage_path: _path, ...metadata }) => metadata), from_address: mailConnection().from, reply_to: settings.contact_email, created_by: auth.email, updated_by: auth.email }).select("*").single();
    if (error) return dbError(error);
    return json({ item: data }, 201);
  } catch (error) { return json({ error: error instanceof Error ? error.message : "No se pudo preparar el expediente" }, 400); }
}
