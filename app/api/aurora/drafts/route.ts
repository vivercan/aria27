import { NextRequest } from "next/server";
import { z } from "zod";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { isResource, tables } from "@/lib/aurora/schema";
import { draftInput, draftKey, principalKey } from "@/lib/aurora/drafts";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const resource = req.nextUrl.searchParams.get("resource") || "", id = req.nextUrl.searchParams.get("record_id");
  if (!isResource(resource) || (id && !z.uuid().safeParse(id).success)) return json({ error: "Borrador inválido" }, 400);
  const result = await auroraDb(auth).from("aurora_drafts").select("id,resource,record_id,record_version,request_id,payload,revision,saved_at,cleared_at").eq("principal_key", principalKey(auth)).eq("draft_key", draftKey(resource, id)).maybeSingle();
  if (result.error) return dbError(result.error);
  return json({ item: result.data });
}
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = draftInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isResource(parsed.data?.resource || "")) return json({ error: "Revisa los datos del borrador" }, 400);
  const input = parsed.data, db = auroraDb(auth), principal = principalKey(auth), key = draftKey(input.resource, input.record_id);
  if (input.record_id && isResource(input.resource)) {
    const own = await db.from(tables[input.resource]).select("id").eq("id", input.record_id).maybeSingle();
    if (own.error) return dbError(own.error);
    if (!own.data) return json({ error: "No se encuentra el registro en tu empresa" }, 404);
  }
  if (input.action === "clear") {
    if (!input.revision) return json({ item: null });
    const result = await db.from("aurora_drafts").update({ cleared_at: new Date().toISOString(), payload: {}, revision: input.revision + 1 }).eq("principal_key", principal).eq("draft_key", key).eq("revision", input.revision).select("id,revision,cleared_at").maybeSingle();
    if (result.error) return dbError(result.error);
    if (!result.data) return json({ error: "El borrador cambió en otra ventana" }, 409);
    return json({ item: result.data });
  }
  const deadline = AbortSignal.timeout(12_000);
  try {
    const result = await db.rpc("aurora_save_draft", { p_workspace: auth.workspace_id, p_principal: principal, p_key: key, p_resource: input.resource, p_record: input.record_id, p_version: input.record_version, p_request: input.request_id, p_values: input.payload, p_revision: input.revision }).abortSignal(deadline);
    if (deadline.aborted) return json({ error: "No se pudo confirmar el borrador a tiempo. Vuelve a abrirlo para comprobar su estado." }, 503);
    if (result.error?.code === "PT409" || result.error?.code === "40001") return json({ error: "El borrador cambió en otra ventana. Vuelve a abrirlo para elegir qué recuperar." }, 409);
    if (result.error) return dbError(result.error);
    return json({ item: result.data });
  } catch {
    return json({ error: "No se pudo confirmar el borrador. Vuelve a abrirlo para comprobar su estado." }, 503);
  }
}
