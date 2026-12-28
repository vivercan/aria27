import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { legalQuerySchema, documentJurisdictionAliases, authorityEntityAliases } from "@/lib/aurora/legal-catalog";
import { DOCUMENT_COLUMNS } from "@/lib/aurora/legal-catalog-server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const parsed = legalQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return json({ error: "Consulta de catálogo inválida" }, 400);
  const p = parsed.data, db = getSupabaseAdmin(), end = p.offset + 35;
  if (p.mode === "search") {
    if (p.q.length < 2) return json({ items: [] });
    const r = await db.rpc("aurora_legal_search_v2", { q: p.q, take: 36, skip: p.offset,
      jurisdictions: p.jurisdiction ? documentJurisdictionAliases(p.jurisdiction) : null,
      institution_filter: p.institution || null, type_filter: p.document_type || null,
      sort_by: p.sort === "title" ? "relevance" : p.sort });
    const total = Number(r.data?.[0]?.total || 0);
    return r.error ? dbError(r.error) : json({ items: r.data || [], total,
      next: total > end + 1 ? end + 1 : null, review_status: "no_revisado" });
  }
  if (p.mode === "article") {
    const r = await db.from("legal_articles").select("id,document_id,article_number,title,text,section,occurrence,source_url,source_content_hash,review_status").eq("id", p.id!).maybeSingle();
    return r.error ? dbError(r.error) : r.data ? json({ item: r.data }) : json({ error: "Artículo no encontrado" }, 404);
  }
  if (p.mode === "document") {
    const d = await db.from("legal_document_catalog").select(DOCUMENT_COLUMNS).eq("id", p.id!).maybeSingle();
    if (d.error) return dbError(d.error); if (!d.data) return json({ error: "Documento no encontrado" }, 404);
    let query = db.from("legal_articles").select("id,article_number,title,section,occurrence", { count: "exact" }).eq("document_id", p.id!);
    if (p.article) query = query.eq("article_number", p.article);
    const r = await query.order("char_start").range(p.offset, end);
    return r.error ? dbError(r.error) : json({ document: d.data, items: r.data, total: r.count, next: (r.count || 0) > end + 1 ? end + 1 : null });
  }
  if (p.mode === "authorities") {
    let query = db.from("authorities").select("id,entity,type,name,address,phone,source_url,url,verified_at,status,competence", { count: "exact" });
    if (p.entity) query = query.in("entity", authorityEntityAliases(p.entity));
    const r = await query.order("entity").order("type").order("name").order("id").range(p.offset, end);
    return r.error ? dbError(r.error) : json({ items: r.data, total: r.count, next: (r.count || 0) > end + 1 ? end + 1 : null });
  }
  if (p.mode === "noms") {
    const r = await db.from("legal_nom_current").select("id,code,title,dof_date,status,source_url,scope,notes,fetched_at,content_hash,review_status").order("code");
    return r.error ? dbError(r.error) : json({ items: r.data });
  }
  if (p.mode === "rules") {
    const [salary, overtime, termination] = await Promise.all([
      db.from("salary_tables").select("id,year,zone,amount,effective_from,source_url,notes,review_status,content_hash").order("year").order("zone"),
      db.from("overtime_rules").select("id,year,double_hours,triple_hours,max_per_day,max_days_per_week,max_combined,source_url,notes,review_status,content_hash").order("year"),
      db.from("termination_rules").select("id,case,articles,conditions,components,source_url,notes,review_status,content_hash").order("case"),
    ]);
    const error = salary.error || overtime.error || termination.error;
    return error ? dbError(error) : json({ salary: salary.data, overtime: overtime.data, termination: termination.data });
  }
  let query = db.from("legal_document_catalog").select(DOCUMENT_COLUMNS, { count: "exact" });
  if (p.jurisdiction) query = query.in("jurisdiction", documentJurisdictionAliases(p.jurisdiction));
  if (p.institution) query = query.eq("institution", p.institution);
  if (p.document_type) query = query.eq("document_type", p.document_type);
  if (p.sort === "publication") query = query.order("published_date", { ascending: false, nullsFirst: false });
  if (p.sort === "incorporation") query = query.order("fetched_at", { ascending: false });
  const r = await query.order("title").order("fetched_at", { ascending: false }).order("id").range(p.offset, end);
  return r.error ? dbError(r.error) : json({ items: r.data, total: r.count, next: (r.count || 0) > end + 1 ? end + 1 : null });
}
