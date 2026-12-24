import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { templateSchema } from "@/lib/aurora/workspace";
import { includedTemplates, officialTemplates } from "@/lib/aurora/legal-catalog-server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const offset = Number(req.nextUrl.searchParams.get("offset") || 0);
  if (!Number.isInteger(offset) || offset < 0) return json({ error: "Página inválida" }, 400);
  const { data, error, count } = await getSupabaseAdmin().from("aurora_templates").select("*", { count: "exact" }).order("name").order("id").range(offset, offset + 199);
  if (error) return dbError(error);
  let included, official, catalog_error;
  if (offset === 0) {
    try { [included, official] = await Promise.all([includedTemplates(), officialTemplates()]); }
    catch { catalog_error = "El archivo legal no respondió. Se muestran los 36 machotes de respaldo y tus formatos."; }
  }
  return json({ items: data, included, official, catalog_error, total: count, next: count && offset + 200 < count ? offset + 200 : null });
}
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = templateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues.map(i => i.message).join(" · ") }, 400);
  const { data, error } = await getSupabaseAdmin().from("aurora_templates").insert({ ...parsed.data, created_by: auth.email, updated_by: auth.email }).select().single();
  if (error) return dbError(error); return json({ item: data }, 201);
}
