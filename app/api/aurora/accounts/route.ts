import { NextRequest } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
export const dynamic = "force-dynamic";
const base = { workspace_id: z.uuid().optional() };
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("invite"), ...base, username: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._@+-]{2,119}$/).refine(v => v !== "aurora"), name: z.string().trim().min(1).max(200), role: z.enum(["admin", "editor", "viewer"]) }).strict(),
  z.object({ action: z.literal("renew"), ...base, id: z.uuid() }).strict(),
  z.object({ action: z.literal("update"), ...base, id: z.uuid(), role: z.enum(["admin", "editor", "viewer"]), active: z.boolean() }).strict(),
  z.object({ action: z.literal("workspace"), name: z.string().trim().min(1).max(200) }).strict(),
]);
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const db = getSupabaseAdmin();
  const target = req.nextUrl.searchParams.get("workspace_id") || auth.workspace_id;
  if (!z.uuid().safeParse(target).success || (auth.account_id && target !== auth.workspace_id)) return json({ error: "Espacio no autorizado" }, 403);
  const [users, workspaces] = await Promise.all([
    db.from("aurora_accounts").select("id,username,name,role,active,created_at").eq("workspace_id", target).order("name").limit(200),
    auth.account_id ? db.from("aurora_workspaces").select("id,name,legacy").eq("id", auth.workspace_id) : db.from("aurora_workspaces").select("id,name,legacy").eq("active", true).order("name").limit(200),
  ]);
  if (users.error || workspaces.error) return dbError(users.error || workspaces.error);
  return json({ items: users.data, workspaces: workspaces.data, workspace_id: target, platform_owner: !auth.account_id });
}
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Revisa nombre, usuario y permiso" }, 400);
  const p = parsed.data, db = getSupabaseAdmin();
  if (p.action === "workspace") {
    if (auth.account_id) return json({ error: "Solo el propietario puede crear empresas" }, 403);
    const created = await db.rpc("aurora_create_workspace", { p_name: p.name, p_actor: auth.email });
    return created.error ? dbError(created.error) : json({ workspace_id: created.data }, 201);
  }
  const target = p.workspace_id || auth.workspace_id;
  if (auth.account_id && target !== auth.workspace_id) return json({ error: "Espacio no autorizado" }, 403);
  const space = await db.from("aurora_workspaces").select("id").eq("id", target).eq("active", true).maybeSingle();
  if (space.error) return dbError(space.error);
  if (!space.data) return json({ error: "Empresa no disponible" }, 404);
  if (p.action === "update") {
    if (p.id === auth.account_id && (!p.active || p.role !== "admin")) return json({ error: "Conserva tu acceso administrador; otra persona puede modificarlo" }, 409);
    const result = await db.rpc("aurora_change_account", { p_workspace: target, p_account: p.id, p_role: p.role, p_active: p.active, p_actor: auth.email });
    if (result.error) return json({ error: "No se pudo cambiar el permiso. Debe quedar al menos un administrador activo." }, 409);
    return result.data ? json({ ok: true }) : json({ error: "Usuario no encontrado" }, 404);
  }
  let accountId: string;
  if (p.action === "invite") {
    const created = await db.from("aurora_accounts").insert({ workspace_id: target, username: p.username, name: p.name, role: p.role }).select("id").single();
    if (created.error) return dbError(created.error);
    accountId = created.data.id;
  } else {
    const account = await db.from("aurora_accounts").select("id").eq("id", p.id).eq("workspace_id", target).eq("active", true).maybeSingle();
    if (account.error) return dbError(account.error);
    if (!account.data) return json({ error: "Usuario no encontrado" }, 404);
    accountId = account.data.id;
  }
  const token = randomBytes(32).toString("hex"), expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const result = await db.rpc("aurora_issue_account_invite", { p_account: accountId, p_hash: createHash("sha256").update(token).digest("hex"), p_expires: expires, p_actor: auth.email });
  if (result.error) return json({ error: "El usuario está registrado, pero el enlace no se pudo crear. Usa Renovar enlace." }, 503);
  return json({ id: accountId, activation_path: `/aurora-rh/activar#${token}`, expires_at: expires }, 201);
}
