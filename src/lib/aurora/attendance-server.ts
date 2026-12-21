import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function auroraIntegration() {
  const { data, error } = await getSupabaseAdmin().from("aurora_integration_settings")
    .select("tenant_id,aria_base_url,aria_api_key_id,enabled,auto_sync,last_success_at,last_error_code,next_retry_at")
    .eq("workspace_key", "aurora").single();
  if (error || !data) throw new Error("La conexión de asistencias todavía no está disponible.");
  return data as {
    tenant_id: string; aria_base_url: string; aria_api_key_id: string | null;
    enabled: boolean; auto_sync: boolean; last_success_at: string | null;
    last_error_code: string | null; next_retry_at: string | null;
  };
}
