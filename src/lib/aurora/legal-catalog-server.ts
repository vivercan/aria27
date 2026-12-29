import { getSupabaseAdmin } from "@/lib/supabase-server";
import { archivedTemplate } from "./legal-catalog";

export const DOCUMENT_COLUMNS = "id,title,jurisdiction,source_url,fetched_at,content_hash,last_amendment,effective_date,review_status,notes,media_type,ocr,published_date,institution,document_type,family_count,family_key,family_title";
export const TEMPLATE_COLUMNS = "id,name,body,jurisdiction,category,notes,source_url,source_type,format,template_key,fetched_at,content_hash,review_status";
export async function includedTemplates() {
  const db = getSupabaseAdmin();
  const result = await db.from("legal_template_current").select(TEMPLATE_COLUMNS).eq("source_type", "borrador").eq("format", "docx").order("name");
  if (result.error) throw new Error("No se pudo consultar el catálogo de machotes");
  return (result.data || []).map(archivedTemplate);
}
export async function officialTemplates() {
  const result = await getSupabaseAdmin().from("legal_template_current")
    .select("id,name,category,source_url,fetched_at,content_hash,notes,format")
    .eq("source_type", "oficial").order("name");
  if (result.error) throw new Error("No se pudo consultar el catálogo oficial");
  return result.data || [];
}
