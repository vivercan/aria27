import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { operationInput, mexicoDay, addCalendarDays } from "@/lib/aurora/operations";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const db = auroraDb(auth), mode = req.nextUrl.searchParams.get("mode") || "overview";
  if (mode === "lookups") {
    const [accounts, vacancies] = await Promise.all([
      getSupabaseAdmin().from("aurora_accounts").select("id,name,role", { count: "exact" }).eq("workspace_id", auth.workspace_id).eq("active", true).order("name").limit(500),
      db.from("aurora_vacancies").select("id,title,assigned_account_id,document_checklist,updated_at", { count: "exact" }).order("created_at", { ascending: false }).limit(500),
    ]);
    if (accounts.error || vacancies.error) return dbError(accounts.error || vacancies.error);
    return json({ accounts: accounts.data, vacancies: vacancies.data, truncated: (accounts.count || 0) > 500 || (vacancies.count || 0) > 500 });
  }
  if (mode === "agenda") {
    const from = req.nextUrl.searchParams.get("from") || mexicoDay(), until = req.nextUrl.searchParams.get("until") || addCalendarDays(from, 30);
    const offset = Number(req.nextUrl.searchParams.get("offset") || 0);
    if (!z.iso.date().safeParse(from).success || !z.iso.date().safeParse(until).success || until < from || Date.parse(until) - Date.parse(from) > 366 * 86400000 || !Number.isInteger(offset) || offset < 0) return json({ error: "Revisa el intervalo de la agenda (máximo un año)" }, 400);
    const result = await db.from("aurora_agenda").select("*", { count: "exact" }).gte("starts_at", from + "T00:00:00-06:00").lt("starts_at", addCalendarDays(until, 1) + "T00:00:00-06:00").order("starts_at").order("id").range(offset, offset + 99);
    if (result.error) return dbError(result.error);
    return json({ items: result.data, total: result.count, next: (result.count || 0) > offset + 100 ? offset + 100 : null });
  }
  if (mode !== "overview") return json({ error: "Consulta desconocida" }, 400);
  const today = mexicoDay(), until = addCalendarDays(today, 7);
  const result = await db.rpc("aurora_operations_attention", { p_workspace: auth.workspace_id, p_today: today, p_until: until }, { count: "exact" }).limit(300);
  if (result.error) return dbError(result.error);
  return json({ today, until, items: result.data || [], total: result.count, truncated: (result.count || 0) > 300 });
}

export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = operationInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues.map(i => i.message).join(" · ") }, 400);
  const input = parsed.data, db = auroraDb(auth);
  if ("assigned_account_id" in input.values && input.values.assigned_account_id) {
    const account = await getSupabaseAdmin().from("aurora_accounts").select("id").eq("workspace_id", auth.workspace_id).eq("id", input.values.assigned_account_id).eq("active", true).maybeSingle();
    if (account.error) return dbError(account.error);
    if (!account.data) return json({ error: "Selecciona un responsable activo de tu empresa" }, 400);
  }
  const table = { candidate: "aurora_candidates", vacancy: "aurora_vacancies", document: "aurora_documents", agenda: "aurora_agenda" }[input.action];
  if (input.action === "agenda" && !input.updated_at) {
    const result = await db.from(table).insert({ id: input.id, ...input.values, created_by: auth.email, updated_by: auth.email }).select().single();
    if (result.error?.code === "23505") {
      const existing = await db.from(table).select("*").eq("id", input.id).maybeSingle();
      if (existing.error) return dbError(existing.error);
      if (existing.data?.created_by === auth.email && Object.entries(input.values).every(([key, value]) => key.endsWith("_at") && value ? Date.parse(String(existing.data[key])) === Date.parse(String(value)) : JSON.stringify(existing.data[key]) === JSON.stringify(value))) return json({ item: existing.data, recovered: true });
      return json({ error: "Esta cita ya existe con otros datos. Actualiza la agenda." }, 409);
    }
    if (result.error) return dbError(result.error);
    return json({ item: result.data }, 201);
  }
  const result = await db.from(table).update({ ...input.values, updated_by: auth.email }).eq("id", input.id).eq("updated_at", input.updated_at).select().maybeSingle();
  if (result.error) return dbError(result.error);
  if (!result.data) return json({ error: "El registro cambió en otra ventana. Actualiza antes de guardar." }, 409);
  return json({ item: result.data });
}
