import { NextRequest } from "next/server";
import { z } from "zod";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { leadSchema } from "@/lib/aurora/sourcing";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const db = auroraDb(auth), now = new Date().toISOString();
  const expired = await db.from("aurora_sourcing_leads").delete().lte("expires_at", now);
  if (expired.error) return dbError(expired.error);
  const r = await db.from("aurora_sourcing_leads").select("*", { count: "exact" }).gt("expires_at", now).order("created_at", { ascending: false }).limit(200);
  return r.error ? dbError(r.error) : json({ items: r.data, total: r.count });
}
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const p = leadSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) return json({ error: "Revisa el nombre y el enlace del perfil profesional público" }, 400);
  const r = await auroraDb(auth).from("aurora_sourcing_leads").insert({ ...p.data, created_by: auth.email, updated_by: auth.email }).select().single();
  return r.error ? dbError(r.error) : json({ item: r.data }, 201);
}
export async function PATCH(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const p = z.object({ id: z.uuid(), consent_reference: z.string().trim().min(1).max(1000), consent_date: z.iso.date() }).strict().safeParse(await req.json().catch(() => null));
  if (!p.success) return json({ error: "Registra la referencia y fecha de la autorización" }, 400);
  const r = await auroraDb(auth).rpc("aurora_convert_lead", { p_workspace: auth.workspace_id, p_lead: p.data.id, p_consent: p.data.consent_reference, p_date: p.data.consent_date, p_actor: auth.email });
  if (r.error) return json({ error: "No se pudo incorporar. Revisa la autorización y su fecha." }, 409);
  return r.data ? json({ candidate_id: r.data }) : json({ error: "El perfil ya no está disponible" }, 404);
}
