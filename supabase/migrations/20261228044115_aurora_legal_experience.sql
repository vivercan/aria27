-- Read-only shared archive enrichment and private preferences/review workflow.
-- No original, legal review status, byte hash or literal text is overwritten.
begin;

create table public.aurora_legal_favorites (
 workspace_id uuid not null references public.aurora_workspaces(id),
 principal_key text not null check (length(principal_key) between 1 and 160),
 document_id uuid not null references public.legal_documents(id),
 created_at timestamptz not null default now(),
 primary key(workspace_id,principal_key,document_id)
);
create table public.aurora_legal_reviews (
 workspace_id uuid not null references public.aurora_workspaces(id),
 document_id uuid not null references public.legal_documents(id),
 assigned_account_id uuid,
 responsible text not null default '' check(length(responsible)<=200),
 status text not null default 'pendiente' check(status in ('pendiente','en_revision','listo_para_dictamen')),
 notes text not null default '' check(length(notes)<=4000),
 updated_by text not null check(length(updated_by)<=160),
 updated_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,document_id),
 foreign key(workspace_id,assigned_account_id) references public.aurora_accounts(workspace_id,id)
);
create index aurora_legal_reviews_assignee_idx on public.aurora_legal_reviews(workspace_id,assigned_account_id,status);
alter table public.aurora_legal_favorites enable row level security;
alter table public.aurora_legal_reviews enable row level security;
revoke all on public.aurora_legal_favorites,public.aurora_legal_reviews from public,anon,authenticated;
grant select,insert,update,delete on public.aurora_legal_favorites,public.aurora_legal_reviews to service_role;

create function public.aurora_source_institution(source_url text)
returns text language sql immutable parallel safe set search_path=pg_catalog as $$
 select case
 when source_url ~* '^https?://([^/]+\.)?diputados\.gob\.mx/' then 'Cámara de Diputados'
 when source_url ~* '^https?://([^/]+\.)?imss\.gob\.mx/' then 'IMSS'
 when source_url ~* '^https?://([^/]+\.)?sat\.gob\.mx/' then 'SAT'
 when source_url ~* '^https?://([^/]+\.)?stps\.gob\.mx/' then 'STPS'
 when source_url ~* '^https?://([^/]+\.)?dof\.gob\.mx/' then 'DOF'
 when source_url ~* '^https?://([^/]+\.)?infonavit\.org\.mx/' then 'Infonavit'
 when source_url ~* '^https?://([^/]+\.)?centrolaboral\.gob\.mx/' then 'CFCRL'
 when source_url ~* '^https?://([^/]+\.)?gob\.mx/' then 'Gobierno de México'
 else regexp_replace(regexp_replace(source_url,'^https?://',''),'[/?:].*$','') end;
$$;
revoke all on function public.aurora_source_institution(text) from public,anon,authenticated;
grant execute on function public.aurora_source_institution(text) to service_role;

create view public.legal_document_catalog with(security_invoker=true) as
 select d.id,d.title,d.jurisdiction,d.source_url,d.fetched_at,d.content_hash,
 d.last_amendment,d.effective_date,d.review_status,d.notes,d.media_type,d.ocr,d.published_date,
 coalesce(nullif(r.agency,''),public.aurora_source_institution(d.source_url)) institution,
 s.type document_type,count(*) over(partition by d.source_url)::integer family_count
 from public.legal_documents d join public.legal_sources s on s.id=d.source_id
 left join public.legal_refresh_sources r on r.source_url=d.source_url;
revoke all on public.legal_document_catalog from public,anon,authenticated;
grant select on public.legal_document_catalog to service_role;

create view public.legal_refresh_source_status with(security_invoker=true) as
 select s.*,
 (s.last_original_hash is not null and (s.last_document_id is null or s.last_original_hash is distinct from s.last_hash)) or
 (s.last_document_id is not null and (qa.id is null or cardinality(qa.flagged_pages)>0)) pending_extraction,
 (s.enabled and (s.last_checked_at is null or s.last_checked_at<now()-interval '36 hours')) overdue
 from public.legal_refresh_sources s left join public.legal_document_quality qa on qa.id=s.last_document_id;
revoke all on public.legal_refresh_source_status from public,anon,authenticated;
grant select on public.legal_refresh_source_status to service_role;

-- Markers are plain text. The client renders them as React text/mark nodes, never HTML.
create function public.aurora_legal_query(q text)
returns tsquery language plpgsql stable set search_path=public,pg_catalog as $$
declare result tsquery; item record; target tsquery;
begin
 result:=websearch_to_tsquery('spanish',regexp_replace(left(q,160),'\mNOM\s+(\d{3})\M','NOM-\1','gi'));
 for item in select * from (values
 ('LFT','Ley Federal del Trabajo'),('RH','recursos humanos'),('RRHH','recursos humanos'),
 ('IMSS','Instituto Mexicano del Seguro Social'),('INFONAVIT','Instituto del Fondo Nacional de la Vivienda para los Trabajadores'),
 ('PTU','participación de los trabajadores en las utilidades'),('PTU','reparto de utilidades'),
 ('CDMX','Ciudad de México'),('RFC','Registro Federal de Contribuyentes'),('CURP','Clave Única de Registro de Población'),
 ('STPS','Secretaría del Trabajo y Previsión Social'),('horas extras','horas extraordinarias')
 ) synonyms(short_name,long_name) loop
  target:=plainto_tsquery('spanish',item.short_name);
  result:=ts_rewrite(result,target,target || phraseto_tsquery('spanish',item.long_name));
 end loop;
 return result;
end;
$$;
revoke all on function public.aurora_legal_query(text) from public,anon,authenticated;
grant execute on function public.aurora_legal_query(text) to service_role;

create function public.aurora_legal_search_v2(q text, take integer default 36, skip integer default 0,
 jurisdictions text[] default null, institution_filter text default null,type_filter text default null, sort_by text default 'relevance')
returns table(kind text,record_id uuid,title text,source_url text,excerpt text,rank real,
 document_id uuid,jurisdiction text,institution text,document_type text,published_date date,fetched_at timestamptz,total bigint)
language sql stable security invoker set search_path=public,pg_catalog,extensions as $$
 with terms as (
 select query,case when querytree(query) in ('T','') then null::tsquery
 else regexp_replace(querytree(query),'<[0-9]+>|<->','&','g')::tsquery end prefilter
 from (select public.aurora_legal_query(q) query) expanded
 ), docs as (
 select d.id,d.title,d.source_url,d.jurisdiction,d.published_date,d.fetched_at,
 c.institution,c.document_type,setweight(to_tsvector('spanish',d.title),'A') title_vector,
 case when qa.id is null then d.tsv else setweight(to_tsvector('spanish',d.title),'A') || qa.tsv end vector
 from legal_documents d join legal_document_catalog c on c.id=d.id
 left join legal_document_quality qa on qa.id=d.id cross join terms t
 where (t.prefilter is null or d.tsv @@ t.prefilter)
 and (jurisdictions is null or d.jurisdiction=any(jurisdictions))
 and (institution_filter is null or c.institution=institution_filter)
 and (type_filter is null or c.document_type=type_filter)
 ), hits as (
 select 'articulo'::text kind,a.id record_id,d.title||' · Artículo '||a.article_number title,a.source_url,
 null::text excerpt,ts_rank_cd((d.title_vector||a.tsv),t.query) rank,
 d.id document_id,d.jurisdiction,d.institution,d.document_type,d.published_date,d.fetched_at
 from legal_articles a join docs d on d.id=a.document_id cross join terms t
 where d.vector @@ t.query and (d.title_vector||a.tsv) @@ t.query and a.section='principal'
 union all
 select 'documento',d.id,d.title,d.source_url,null::text,
 ts_rank_cd(d.vector,t.query),d.id,d.jurisdiction,d.institution,d.document_type,d.published_date,d.fetched_at
 from docs d cross join terms t where d.vector @@ t.query
 union all
 select 'autoridad',a.id,a.name||' · '||a.entity,a.source_url,coalesce(a.address,'Domicilio no publicado en fuente'),
 ts_rank_cd(a.tsv,t.query),null::uuid,a.entity,public.aurora_source_institution(a.source_url),'autoridad',null::date,a.fetched_at
 from authorities a cross join terms t
 where jurisdictions is null and institution_filter is null and type_filter is null and (a.tsv @@ t.query or a.name operator(extensions.%) q)
 union all
 select 'nom',n.id,n.code||' · '||n.title,n.source_url,coalesce(n.scope,''),1::real,null::uuid,n.jurisdiction,public.aurora_source_institution(n.source_url),'nom',n.dof_date,n.fetched_at
 from legal_nom_current n where jurisdictions is null and institution_filter is null and type_filter is null
 and (n.code ilike '%'||q||'%' or n.title operator(extensions.%) q or to_tsvector('spanish',n.code||' '||n.title) @@ (select query from terms))
 union all
 select 'horas_extra',o.id,'Horas extra '||o.year,o.source_url,o.double_hours||' dobles; '||o.triple_hours||' triples. Ver condiciones del decreto.',
 1::real,null::uuid,o.jurisdiction,'DOF','horas_extra',o.effective_date,o.fetched_at
 from overtime_rules o where jurisdictions is null and institution_filter is null and type_filter is null
 and to_tsvector('spanish','horas extra '||o.year) @@ (select query from terms)
 ), paged as materialized (
 select h.*,count(*) over() total from hits h
 order by case when sort_by='publication' then h.published_date end desc nulls last,
 case when sort_by='incorporation' then h.fetched_at end desc,
 case when sort_by='title' then h.title end,
 h.rank desc,h.title,h.record_id
 limit greatest(1,least(take,60)) offset greatest(0,least(skip,100000)))
 select p.kind,p.record_id,p.title,p.source_url,
 case when p.kind='articulo' then ts_headline('spanish',a.text,t.query,'StartSel=⟦,StopSel=⟧,MaxWords=45,MinWords=12,MaxFragments=2')
 when p.kind='documento' then ts_headline('spanish',coalesce(qa.search_text,d.full_text),t.query,'StartSel=⟦,StopSel=⟧,MaxWords=45,MinWords=12,MaxFragments=2')
 else p.excerpt end excerpt,p.rank,p.document_id,p.jurisdiction,p.institution,p.document_type,p.published_date,p.fetched_at,p.total
 from paged p cross join terms t
 left join legal_articles a on p.kind='articulo' and a.id=p.record_id
 left join legal_documents d on p.kind='documento' and d.id=p.record_id
 left join legal_document_quality qa on p.kind='documento' and qa.id=p.record_id
 order by case when sort_by='publication' then p.published_date end desc nulls last,
 case when sort_by='incorporation' then p.fetched_at end desc,
 case when sort_by='title' then p.title end,p.rank desc,p.title,p.record_id;
$$;
revoke all on function public.aurora_legal_search_v2(text,integer,integer,text[],text,text,text) from public,anon,authenticated;
grant execute on function public.aurora_legal_search_v2(text,integer,integer,text[],text,text,text) to service_role;
create function public.aurora_legal_catalog_options()
returns jsonb language sql stable security invoker set search_path=public,pg_catalog as $$
 select jsonb_build_object('institutions',coalesce((select jsonb_agg(institution order by institution) from (select distinct institution from legal_document_catalog) a),'[]'::jsonb),
 'types',coalesce((select jsonb_agg(document_type order by document_type) from (select distinct document_type from legal_document_catalog) a),'[]'::jsonb),
 'documents',(select count(*) from legal_documents),'ocr',(select count(*) from legal_documents where ocr));
$$;
create function public.aurora_legal_coverage()
returns table(jurisdiction text,documents bigint,ocr bigint,registered_sources bigint)
language sql stable security invoker set search_path=public,pg_catalog as $$
 select coalesce(d.jurisdiction,s.jurisdiction),coalesce(d.n,0),coalesce(d.ocr,0),coalesce(s.n,0)
 from (select jurisdiction,count(*) n,count(*) filter(where ocr) ocr from legal_documents group by jurisdiction) d
 full join (select jurisdiction,count(*) n from legal_sources group by jurisdiction) s using(jurisdiction);
$$;
revoke all on function public.aurora_legal_catalog_options(),public.aurora_legal_coverage() from public,anon,authenticated;
grant execute on function public.aurora_legal_catalog_options(),public.aurora_legal_coverage() to service_role;
create index legal_refresh_events_checked_idx on public.legal_refresh_events(checked_at desc);
create function public.aurora_legal_daily_summary()
returns table(day date,incorporated bigint,originals_saved bigint,unchanged bigint,retries bigint,blocked bigint)
language sql stable security invoker set search_path=public,pg_catalog as $$
 select (checked_at at time zone 'America/Mexico_City')::date,
 count(*) filter(where outcome='imported'),
 count(*) filter(where outcome='imported' or details->>'original_verified'='true'),
 count(*) filter(where outcome='unchanged'),count(*) filter(where outcome='retry'),count(*) filter(where outcome='blocked')
 from legal_refresh_events where checked_at>=now()-interval '14 days'
 group by 1 order by 1 desc;
$$;
revoke all on function public.aurora_legal_daily_summary() from public,anon,authenticated;
grant execute on function public.aurora_legal_daily_summary() to service_role;
notify pgrst,'reload schema';
commit;
