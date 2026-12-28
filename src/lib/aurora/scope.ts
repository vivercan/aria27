import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export type AuroraPrincipal = {
  email: string; name: string; role: string; workspace_id: string; account_id: string | null;
};
export const privateTables = new Set([
  "aurora_vacancies", "aurora_candidates", "aurora_evaluations", "aurora_people", "aurora_cases",
  "aurora_time_entries", "aurora_documents", "aurora_audit", "aurora_chat", "aurora_workspace_settings",
  "aurora_templates", "aurora_communications", "aurora_sourcing_leads", "aurora_external_connections",
  "aurora_labor_reviews", "aurora_agenda", "aurora_drafts", "aurora_legal_favorites", "aurora_legal_reviews",
]);
const sharedReadTables = new Set(["template_catalog", "legal_template_current", "legal_documents", "legal_document_current", "legal_sources", "legal_articles", "legal_authorities", "legal_termination_rules", "legal_salary_rules", "legal_overtime_rules"]);

/** Scope every private read/write, including lookups by UUID. Never accept the scope from a request body. */
export function scopedAuroraDb(db: SupabaseClient, workspaceId: string): SupabaseClient {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(workspaceId)) throw new Error("Espacio de trabajo inválido");
  return new Proxy(db, {
    get(target, key) {
      if (key !== "from") return Reflect.get(target, key, target);
      return (table: string) => {
        const raw = target.from(table);
        if (sharedReadTables.has(table)) return { select: raw.select.bind(raw) };
        if (!privateTables.has(table)) throw new Error("Recurso fuera del espacio de Aurora");
        const values = (input: Record<string, unknown> | Record<string, unknown>[]) => {
          const bind = (row: Record<string, unknown>) => {
            if (row.workspace_id && row.workspace_id !== workspaceId) throw new Error("El registro pertenece a otro espacio");
            return { ...row, workspace_id: workspaceId };
          };
          return Array.isArray(input) ? input.map(bind) : bind(input);
        };
        return {
          select: (...args: Parameters<typeof raw.select>) => raw.select(...args).eq("workspace_id", workspaceId),
          insert: (input: Record<string, unknown> | Record<string, unknown>[], options?: Parameters<typeof raw.insert>[1]) => raw.insert(values(input), options),
          update: (input: Record<string, unknown>, options?: Parameters<typeof raw.update>[1]) => raw.update(values(input), options).eq("workspace_id", workspaceId),
          delete: (...args: Parameters<typeof raw.delete>) => raw.delete(...args).eq("workspace_id", workspaceId),
        };
      };
    },
  });
}
export function auroraDb(auth: Pick<AuroraPrincipal, "workspace_id">) { return scopedAuroraDb(getSupabaseAdmin(), auth.workspace_id); }
export const canManageAurora = (role: string) => role === "aurora" || role === "admin";

export function permittedAuroraRequest(role: string, method: string, pathname: string, individual = false) {
  if (!["aurora", "admin", "editor", "viewer"].includes(role)) return false;
  // Existing ARIA hardware, owner recovery and passkeys remain bound to the original owner.
  if (individual && /^\/api\/aurora\/(?:attendance|faceid|passkeys|recovery)(?:\/|$)/.test(pathname)) return false;
  const manage = /^\/api\/aurora\/(?:accounts|workspaces|backup)(?:\/|$)/.test(pathname);
  if (manage && !canManageAurora(role)) return false;
  if (["GET", "HEAD"].includes(method)) return true;
  if (method === "POST" && ["/api/aurora/protocol/export", "/api/aurora/templates/export", "/api/aurora/labor/export", "/api/aurora/legal/bundle", "/api/aurora/legal/favorites", "/api/aurora/dossier/archive"].includes(pathname)) return true;
  if (role === "viewer") return false;
  if (/^\/api\/aurora\/(?:settings|connections)(?:\/|$)/.test(pathname) && !canManageAurora(role)) return false;
  return true;
}
