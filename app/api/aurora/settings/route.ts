import { NextRequest } from "next/server";
import { z } from "zod";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { emptyWorkspace, workspaceSchema } from "@/lib/aurora/workspace";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const { data, error } = await auroraDb(auth).from("aurora_workspace_settings").select("data,updated_at").eq("key", "workspace").maybeSingle();
  if (error) return dbError(error);
  // A new company has no saved settings yet. Reading defaults must neither
  // create a row nor reuse another company's data or revision.
  if (!data) return json({ settings: emptyWorkspace(), updated_at: null });
  const parsed = workspaceSchema.safeParse(data.data);
  if (!parsed.success) return dbError({ code: "INVALID_WORKSPACE_SETTINGS" });
  return json({ settings: parsed.data, updated_at: data.updated_at });
}
export async function PATCH(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = z.object({ values: workspaceSchema, updated_at: z.iso.datetime({ offset: true }).nullable() }).strict().safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Revisa los datos y el correo de contacto antes de guardar" }, 400);
  const db = auroraDb(auth), { values, updated_at } = parsed.data;
  // Null means this client observed no row. The existing UNIQUE(workspace_id,key)
  // constraint arbitrates concurrent first saves without overwriting a winner.
  const { data, error } = updated_at === null
    ? await db.from("aurora_workspace_settings").insert({ key: "workspace", data: values, created_by: auth.email, updated_by: auth.email }).select("data,updated_at").single()
    : await db.from("aurora_workspace_settings").update({ data: values, updated_by: auth.email }).eq("key", "workspace").eq("updated_at", updated_at).select("data,updated_at").maybeSingle();
  if (error?.code === "23505") return json({ error: "La configuración cambió. Recarga para revisar la versión actual." }, 409);
  if (error) return dbError(error);
  if (!data) return json({ error: "La configuración cambió. Recarga para revisar la versión actual." }, 409);
  return json({ settings: data.data, updated_at: data.updated_at });
}
