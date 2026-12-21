import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { workspaceSchema } from "@/lib/aurora/workspace";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const { data, error } = await getSupabaseAdmin().from("aurora_workspace_settings").select("data,updated_at").eq("key", "workspace").single();
  if (error) return dbError(error);
  return json({ settings: workspaceSchema.parse(data.data), updated_at: data.updated_at });
}
export async function PATCH(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = z.object({ values: workspaceSchema, updated_at: z.iso.datetime({ offset: true }) }).strict().safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Revisa los datos y el correo de contacto antes de guardar" }, 400);
  const { data, error } = await getSupabaseAdmin().from("aurora_workspace_settings").update({ data: parsed.data.values, updated_by: auth.email }).eq("key", "workspace").eq("updated_at", parsed.data.updated_at).select("data,updated_at").maybeSingle();
  if (error) return dbError(error);
  if (!data) return json({ error: "La configuración cambió. Recarga para revisar la versión actual." }, 409);
  return json({ settings: data.data, updated_at: data.updated_at });
}
