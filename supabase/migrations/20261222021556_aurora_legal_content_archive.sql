-- Content archive only. No changes to existing tenant/auth/UI/assistant objects.
-- Missing legal dates stay NULL; no automated lawyer approval.
begin;
create extension if not exists pg_trgm with schema extensions;

create table public.legal_sources (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  name text not null, type text not null, url text not null, status text not null
);

alter table public.legal_sources enable row level security;
revoke all on public.legal_sources from public, anon, authenticated;
grant select,insert,update,delete on public.legal_sources to service_role;

create table public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  source_id uuid not null references public.legal_sources(id), title text not null, version text not null, published_date date, storage_path text not null, full_text text not null, ocr boolean not null default false, media_type text not null, tsv tsvector generated always as (setweight(to_tsvector('spanish'::regconfig, title),'A') || to_tsvector('spanish'::regconfig, full_text)) stored
);

alter table public.legal_documents enable row level security;
revoke all on public.legal_documents from public, anon, authenticated;
grant select,insert,update,delete on public.legal_documents to service_role;

create table public.legal_articles (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  document_id uuid not null references public.legal_documents(id), article_number text not null, title text not null, text text not null, occurrence integer not null default 1, section text not null, char_start integer not null, char_end integer not null, tsv tsvector generated always as (to_tsvector('spanish'::regconfig, title || ' ' || text)) stored, unique(document_id,article_number,occurrence)
);

alter table public.legal_articles enable row level security;
revoke all on public.legal_articles from public, anon, authenticated;
grant select,insert,update,delete on public.legal_articles to service_role;

create table public.nom_catalog (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  code text not null, title text not null, dof_date date, status text not null check(status in ('vigente','derogada')), url text not null, scope text, applies_to text, evidence jsonb not null default '{}'::jsonb
);

alter table public.nom_catalog enable row level security;
revoke all on public.nom_catalog from public, anon, authenticated;
grant select,insert,update,delete on public.nom_catalog to service_role;

create table public.authorities (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  entity text not null, type text not null check(type in ('centro_conciliacion','tribunal','junta','inspeccion')), name text not null, address text, phone text, url text not null, verified_at timestamptz not null, status text not null, competence text, evidence jsonb not null default '{}'::jsonb, tsv tsvector generated always as (to_tsvector('spanish'::regconfig, entity || ' ' || name || ' ' || coalesce(address,''))) stored
);

alter table public.authorities enable row level security;
revoke all on public.authorities from public, anon, authenticated;
grant select,insert,update,delete on public.authorities to service_role;

create table public.salary_tables (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  year integer not null, zone text not null check(zone in ('general','frontera_norte')), amount numeric(12,2) not null check(amount>0), effective_from date not null, evidence jsonb not null
);

alter table public.salary_tables enable row level security;
revoke all on public.salary_tables from public, anon, authenticated;
grant select,insert,update,delete on public.salary_tables to service_role;

create table public.overtime_rules (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  year integer not null, double_hours integer not null, triple_hours integer not null, max_per_day integer not null, max_days_per_week integer not null, max_combined integer not null, evidence jsonb not null
);

alter table public.overtime_rules enable row level security;
revoke all on public.overtime_rules from public, anon, authenticated;
grant select,insert,update,delete on public.overtime_rules to service_role;

create table public.template_catalog (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  name text not null, template_key text not null, category text not null, format text not null check(format in ('pdf','docx')), source_type text not null check(source_type in ('oficial','borrador')), articles_cited text[] not null, file_path text not null, body text, evidence jsonb not null default '{}'::jsonb
);

alter table public.template_catalog enable row level security;
revoke all on public.template_catalog from public, anon, authenticated;
grant select,insert,update,delete on public.template_catalog to service_role;

create table public.termination_rules (
  id uuid primary key default gen_random_uuid(),
  source_url text not null check (source_url ~ '^https?://'),
  fetched_at timestamptz not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  source_content_hash text check (source_content_hash is null or source_content_hash ~ '^[0-9a-f]{64}$'),
  jurisdiction text not null,
  effective_date date,
  last_amendment date,
  review_status text not null default 'no_revisado' check (review_status in ('no_revisado','revisado_abogado')),
  notes text,
  unique (source_url,content_hash),
  "case" text not null, articles text[] not null, components jsonb not null, conditions text not null, evidence jsonb not null
);

alter table public.termination_rules enable row level security;
revoke all on public.termination_rules from public, anon, authenticated;
grant select,insert,update,delete on public.termination_rules to service_role;

create table public.fetch_log (
 id uuid primary key default gen_random_uuid(), url text not null, source_url text not null,
 status_code integer, error text, fetched_at timestamptz not null default now(),
 content_hash text check(content_hash is null or content_hash ~ '^[0-9a-f]{64}$'),
 phase integer not null, event text not null default 'fetch', details jsonb not null default '{}'::jsonb
);
alter table public.fetch_log enable row level security;
revoke all on public.fetch_log from public,anon,authenticated;
grant select,insert on public.fetch_log to service_role;
create index legal_documents_tsv_idx on public.legal_documents using gin(tsv);
create index legal_articles_tsv_idx on public.legal_articles using gin(tsv);
create index authorities_tsv_idx on public.authorities using gin(tsv);
create index legal_documents_title_trgm_idx on public.legal_documents using gin(title extensions.gin_trgm_ops);
create index authorities_name_trgm_idx on public.authorities using gin(name extensions.gin_trgm_ops);
create index legal_documents_source_idx on public.legal_documents(source_id);
create index legal_articles_document_idx on public.legal_articles(document_id);
create index authorities_entity_type_idx on public.authorities(entity,type);
create index fetch_log_phase_idx on public.fetch_log(phase,fetched_at);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('legal-raw','legal-raw',false,52428800,array['application/pdf','text/html','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/json','text/plain'])
 on conflict(id) do nothing;
-- Access exclusively through existing trusted backend/service role; no public bucket policy.
create function public.aurora_legal_search(q text, take integer default 20)
returns table(kind text, record_id uuid, title text, source_url text, excerpt text, rank real)
language sql stable security invoker set search_path = public,pg_catalog,extensions as $$
 with terms as (select websearch_to_tsquery('spanish', regexp_replace(q,'\mCDMX\M','Ciudad de México','gi')) query), hits as (
 select 'articulo'::text kind, a.id record_id, d.title||' · Artículo '||a.article_number title, a.source_url, left(a.text,600) excerpt, ts_rank_cd(a.tsv,terms.query) rank
 from legal_articles a join legal_documents d on d.id=a.document_id cross join terms where a.tsv @@ terms.query and a.section='principal'
 union all select 'documento',d.id,d.title,d.source_url,left(d.full_text,600),ts_rank_cd(d.tsv,terms.query) from legal_documents d cross join terms where d.tsv @@ terms.query
 union all select 'autoridad',a.id,a.name||' · '||a.entity,a.source_url,coalesce(a.address,'Domicilio no publicado en fuente'),ts_rank_cd(a.tsv,terms.query) from authorities a cross join terms where a.tsv @@ terms.query or a.name operator(extensions.%) q
 union all select 'nom',n.id,n.code||' · '||n.title,n.source_url,coalesce(n.scope,''),1::real from nom_catalog n where n.code ilike '%'||q||'%' or n.title operator(extensions.%) q
 union all select 'horas_extra',o.id,'Horas extra '||o.year,o.source_url,o.double_hours||' dobles; '||o.triple_hours||' triples. Ver condiciones del decreto.',1::real from overtime_rules o where to_tsvector('spanish','horas extra '||o.year) @@ (select query from terms)
 ) select * from hits order by rank desc,title limit greatest(1,least(take,100));
$$;
revoke all on function public.aurora_legal_search(text,integer) from public,anon,authenticated;
grant execute on function public.aurora_legal_search(text,integer) to service_role;
notify pgrst, 'reload schema';
commit;

