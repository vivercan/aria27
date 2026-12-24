-- Literal reconstruction before atomic reindex. Originals and human review are preserved.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create or replace function public.aurora_legal_reindex(document uuid, expected_hash text, items jsonb)
returns integer language plpgsql security invoker set search_path=public,pg_catalog set statement_timeout='30s' set lock_timeout='3s' as $$
declare original text; original_url text; reconstructed text; n integer;
begin
 select full_text,source_url into original,original_url from legal_documents
 where id=document and content_hash=expected_hash for update;
 if not found then raise exception 'Document/hash mismatch'; end if;
 if jsonb_typeof(items) is distinct from 'array' then raise exception 'Expected article array'; end if;
 if exists(select 1 from legal_documents where id=document and review_status<>'no_revisado') or
    exists(select 1 from legal_articles where document_id=document and review_status<>'no_revisado') then
   raise exception 'Human-reviewed articles cannot be replaced'; end if;
 if jsonb_array_length(items)=0 then
   if exists(select 1 from legal_articles where document_id=document) then raise exception 'Empty replacement rejected'; end if;
   return 0;
 end if;
 if exists(
   with entries as (
     select x,ord,coalesce(sum(length(x->>'gap_before')+length(x->>'text'))
       over(order by ord rows between unbounded preceding and 1 preceding),0) previous_chars
     from jsonb_array_elements(items) with ordinality as a(x,ord)
   ) select 1 from entries where
     (x->>'document_id')::uuid is distinct from document or
     x->>'source_content_hash' is distinct from expected_hash or
     x->>'source_url' is distinct from original_url or
     x->>'review_status' is distinct from 'no_revisado' or
     x->>'text' is null or x->>'gap_before' is null or x->>'tail_after' is null or
     (ord<jsonb_array_length(items) and x->>'tail_after'<>'') or
     (x->>'char_start')::bigint is distinct from previous_chars+length(x->>'gap_before') or
     (x->>'char_end')::bigint is distinct from previous_chars+length(x->>'gap_before')+length(x->>'text')
 ) then raise exception 'Invalid provenance or offsets'; end if;
 select string_agg((x->>'gap_before')||(x->>'text')||(x->>'tail_after'),'' order by ord)
 into reconstructed from jsonb_array_elements(items) with ordinality as a(x,ord);
 if reconstructed is distinct from original then raise exception 'Article reconstruction differs from original'; end if;
 delete from legal_articles where document_id=document;
 insert into legal_articles(id,source_url,fetched_at,content_hash,source_content_hash,jurisdiction,
   effective_date,last_amendment,review_status,notes,document_id,article_number,title,text,occurrence,section,char_start,char_end)
 select id,source_url,fetched_at,content_hash,source_content_hash,jurisdiction,
   effective_date,last_amendment,review_status,notes,document_id,article_number,title,text,occurrence,section,char_start,char_end
 from jsonb_populate_recordset(null::public.legal_articles,items);
 get diagnostics n=row_count;
 return n;
end;
$$;
revoke all on function public.aurora_legal_reindex(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.aurora_legal_reindex(uuid,text,jsonb) to service_role;
drop function if exists public.aurora_legal_readback_pending();

create or replace function public.aurora_legal_audit()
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
 'article_substring_mismatch',null,
 'article_substring_verification','client_readback_required',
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

commit;
