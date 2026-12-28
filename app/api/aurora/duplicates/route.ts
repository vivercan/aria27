import { NextRequest } from "next/server";
import { z } from "zod";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { normalizedEmail, normalizedPhone, validDuplicateContact } from "@/lib/aurora/operations";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const email = normalizedEmail(req.nextUrl.searchParams.get("email") || ""), phone = normalizedPhone(req.nextUrl.searchParams.get("phone") || ""), exclude = req.nextUrl.searchParams.get("exclude");
  if (email.length > 320 || phone.length > 40 || (email && !z.email().safeParse(email).success) || (exclude && !z.uuid().safeParse(exclude).success)) return json({ error: "Contacto inválido" }, 400);
  if (!validDuplicateContact(email, phone)) return json({ items: [], more: false });
  const result = await auroraDb(auth).rpc("aurora_candidate_duplicates", { p_workspace: auth.workspace_id, p_email: email, p_phone: phone, p_exclude: exclude });
  if (result.error) return dbError(result.error);
  return json({ items: (result.data || []).slice(0, 20), more: (result.data || []).length > 20 });
}
