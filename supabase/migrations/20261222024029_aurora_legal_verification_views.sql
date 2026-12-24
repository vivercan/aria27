create view public.legal_nom_current with (security_invoker=true) as
select distinct on (code) * from public.nom_catalog
order by code,(dof_date is not null) desc,(scope is not null) desc,created_at desc,id;
create view public.legal_template_current with (security_invoker=true) as
select distinct on (template_key,format) * from public.template_catalog
order by template_key,format,created_at desc,id;
revoke all on public.legal_nom_current,public.legal_template_current from public,anon,authenticated;
grant select on public.legal_nom_current,public.legal_template_current to service_role;

create function public.aurora_legal_audit()
returns jsonb language sql stable security invoker
set search_path=public,pg_catalog as $$
with metadata as (
 select source_url,content_hash,review_status from legal_sources
 union all select source_url,content_hash,review_status from legal_documents
 union all select source_url,content_hash,review_status from legal_articles
 union all select source_url,content_hash,review_status from nom_catalog
 union all select source_url,content_hash,review_status from authorities
 union all select source_url,content_hash,review_status from salary_tables
 union all select source_url,content_hash,review_status from overtime_rules
 union all select source_url,content_hash,review_status from template_catalog
 union all select source_url,content_hash,review_status from termination_rules
), lft as (
 select id from legal_documents where source_url='https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf'
 order by fetched_at desc limit 1
)
select jsonb_build_object(
 'checked_at',now(),
 'counts',jsonb_build_object(
   'documents',(select count(*) from legal_documents),
   'articles',(select count(*) from legal_articles),
   'nom_versions',(select count(*) from nom_catalog),
   'nom_codes',(select count(*) from legal_nom_current),
   'nom_vigente',(select count(*) from legal_nom_current where status='vigente'),
   'nom_status_pending',(select count(*) from legal_nom_current where status='vigencia_no_confirmada'),
   'authorities',(select count(*) from authorities),
   'templates_distinct',(select count(distinct template_key) from legal_template_current),
   'template_files',(select count(*) from legal_template_current),
   'template_drafts',(select count(distinct template_key) from legal_template_current where source_type='borrador'),
   'template_official',(select count(distinct template_key) from legal_template_current where source_type='oficial'),
   'salary_rows',(select count(*) from salary_tables),
   'overtime_rows',(select count(*) from overtime_rules),
   'termination_cases',(select count(distinct "case") from termination_rules)
 ),
 'missing_source_url',(select count(*) from metadata where source_url is null or btrim(source_url)=''),
 'invalid_hash',(select count(*) from metadata where content_hash !~ '^[0-9a-f]{64}$'),
 'lawyer_reviewed',(select count(*) from metadata where review_status='revisado_abogado'),
 'article_substring_mismatch',(select count(*) from legal_articles a join legal_documents d on d.id=a.document_id where a.text<>substring(d.full_text from a.char_start+1 for a.char_end-a.char_start)),
 'article_source_hash_mismatch',(select count(*) from legal_articles a join legal_documents d on d.id=a.document_id where a.source_content_hash is distinct from d.content_hash),
 'lft_principal_articles',(select count(*) from legal_articles where document_id in (select id from lft) and section='principal'),
 'lft_missing_numeric_articles',(select coalesce(jsonb_agg(n),'[]'::jsonb) from generate_series(1,1010) n where not exists(select 1 from legal_articles a where a.document_id in(select id from lft) and a.section='principal' and a.article_number=n::text)),
 'nom_metadata_gaps',(select coalesce(jsonb_agg(code),'[]'::jsonb) from legal_nom_current where status='vigente' and (dof_date is null or scope is null)),
 'templates_missing_citations',(select count(*) from template_catalog where cardinality(articles_cited)=0),
 'entities',(select coalesce(jsonb_agg(x order by entity),'[]'::jsonb) from (select entity,count(*) filter(where type='centro_conciliacion') centers,count(*) filter(where type='tribunal') tribunals,count(*) filter(where type='junta') legacy_boards,count(*) filter(where type='inspeccion') inspection from authorities group by entity)x),
 'raw_bucket_private',(select not public from storage.buckets where id='legal-raw')
);
$$;
revoke all on function public.aurora_legal_audit() from public,anon,authenticated;
grant execute on function public.aurora_legal_audit() to service_role;
notify pgrst,'reload schema';

