import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { templateSchema } from "@/lib/aurora/workspace";
export const dynamic = "force-dynamic";
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return json({ error: "Formato inválido" }, 400);
  const parsed = z.object({ values: templateSchema, updated_at: z.iso.datetime({ offset: true }) }).strict().safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues.map(i => i.message).join(" · ") }, 400);
  const { data, error } = await getSupabaseAdmin().from("aurora_templates").update({ ...parsed.data.values, updated_by: auth.email }).eq("id", id).eq("updated_at", parsed.data.updated_at).select().maybeSingle();
  if (error) return dbError(error);
  if (!data) return json({ error: "El formato cambió. Regresa al catálogo y carga su versión actual." }, 409);
  return json({ item: data });
}
