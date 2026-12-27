import { NextRequest } from "next/server";
import { connectionSchema } from "@/lib/aurora/connections";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const r = await auroraDb(auth).from("aurora_external_connections").select("*").order("institution");
  return r.error ? dbError(r.error) : json({ items: r.data });
}
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const p = connectionSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return json({ error: "Revisa el estado, el responsable, la fecha y el folio o evidencia" }, 400);
  const { updated_at, ...values } = p.data, db = auroraDb(auth);
  const r = updated_at ? await db.from("aurora_external_connections").update({ ...values, updated_by: auth.email }).eq("institution", values.institution).eq("updated_at", updated_at).select().maybeSingle() : await db.from("aurora_external_connections").insert({ ...values, created_by: auth.email, updated_by: auth.email }).select().single();
  if (r.error) return dbError(r.error);
  return r.data ? json({ item: r.data }) : json({ error: "El seguimiento cambió. Recarga antes de guardar." }, 409);
}
