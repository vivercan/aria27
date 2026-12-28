-- Official public originals remain immutable. These objects hold scheduler
-- observations and reproducible derived text, never legal approval.
begin;

create table public.legal_refresh_runs (
 id uuid primary key default gen_random_uuid(),
 run_key text not null unique check (length(run_key) between 1 and 200),
 trigger text not null check (trigger in ('schedule','manual','recovery','quality')),
 status text not null default 'running' check (status in ('running','success','partial','failed','interrupted')),
 started_at timestamptz not null default now(), finished_at timestamptz,
 heartbeat_at timestamptz not null default now(), summary jsonb not null default '{}'::jsonb,
 error_code text
);
create table public.legal_refresh_control (
 singleton boolean primary key default true check (singleton),
 run_id uuid references public.legal_refresh_runs(id), owner uuid,
 lease_until timestamptz not null default '-infinity'
);
insert into public.legal_refresh_control(singleton) values(true);
create table public.legal_refresh_sources (
 id uuid primary key default gen_random_uuid(), source_url text not null unique check (source_url ~ '^https?://'),
 title text not null, agency text not null default '', jurisdiction text not null default 'MX',
 kind text not null check (kind in ('document','index')), config jsonb not null default '{}'::jsonb,
 origin_url text, enabled boolean not null default true, discovered_at timestamptz not null default now(),
 last_checked_at timestamptz, last_success_at timestamptz, last_archived_at timestamptz,
 last_original_archived_at timestamptz, last_original_storage_path text,
 last_original_hash text check(last_original_hash is null or last_original_hash ~ '^[a-f0-9]{64}$'),
 last_hash text check(last_hash is null or last_hash ~ '^[a-f0-9]{64}$'),
 last_document_id uuid references public.legal_documents(id),
 status text not null default 'pending' check(status in ('pending','unchanged','imported','index_checked','retry','blocked')),
 consecutive_failures integer not null default 0 check(consecutive_failures>=0),
 next_attempt_at timestamptz, error_code text
);
create table public.legal_refresh_events (
 id uuid primary key default gen_random_uuid(), run_id uuid not null references public.legal_refresh_runs(id),
 source_id uuid not null references public.legal_refresh_sources(id), source_url text not null,
 outcome text not null check(outcome in ('imported','unchanged','index_checked','retry','blocked')),
 document_id uuid references public.legal_documents(id),
 content_hash text check(content_hash is null or content_hash ~ '^[a-f0-9]{64}$'),
 checked_at timestamptz not null default now(), details jsonb not null default '{}'::jsonb,
 unique(run_id,source_id)
);
create table public.legal_document_quality (
 id uuid primary key references public.legal_documents(id),
 source_content_hash text not null check(source_content_hash ~ '^[a-f0-9]{64}$'),
 search_text text not null,
 tsv tsvector generated always as (to_tsvector('spanish'::regconfig,search_text)) stored,
 pages_count integer not null check(pages_count between 1 and 1500),
 flagged_pages integer[] not null default '{}', missing_metadata text[] not null default '{}',
 issues jsonb not null default '[]'::jsonb check(jsonb_typeof(issues)='array'),
 checked_at timestamptz not null default now(), analyzer_version integer not null
);
create table public.legal_document_pages (
 id uuid primary key default gen_random_uuid(), document_id uuid not null references public.legal_documents(id),
 page_number integer not null check(page_number between 1 and 1500),
 text text not null, search_text text not null, ocr_applied boolean,
 characters integer not null check(characters>=0),
 issues jsonb not null default '[]'::jsonb check(jsonb_typeof(issues)='array'),
 unique(document_id,page_number)
);

alter table public.legal_refresh_runs enable row level security;
alter table public.legal_refresh_control enable row level security;
alter table public.legal_refresh_sources enable row level security;
alter table public.legal_refresh_events enable row level security;
alter table public.legal_document_quality enable row level security;
alter table public.legal_document_pages enable row level security;
revoke all on public.legal_refresh_runs,public.legal_refresh_control,public.legal_refresh_sources,
 public.legal_refresh_events,public.legal_document_quality,public.legal_document_pages from public,anon,authenticated;
grant select,insert,update on public.legal_refresh_runs,public.legal_refresh_control,public.legal_refresh_sources,
 public.legal_refresh_events,public.legal_document_quality,public.legal_document_pages to service_role;
create index legal_refresh_sources_due_idx on public.legal_refresh_sources(next_attempt_at,last_checked_at) where enabled;
create index legal_refresh_events_run_idx on public.legal_refresh_events(run_id,checked_at);
create index legal_refresh_events_source_idx on public.legal_refresh_events(source_id,checked_at);
create index legal_refresh_runs_started_idx on public.legal_refresh_runs(started_at desc);
create index legal_refresh_sources_document_idx on public.legal_refresh_sources(last_document_id);
create index legal_document_quality_tsv_idx on public.legal_document_quality using gin(tsv);

create function public.aurora_legal_refresh_begin(p_run_key text,p_owner uuid,p_trigger text default 'manual')
returns jsonb language plpgsql security invoker set search_path=public,pg_catalog as $$
declare guard legal_refresh_control%rowtype; run legal_refresh_runs%rowtype;
begin
 if p_run_key is null or length(p_run_key) not between 1 and 200 or p_owner is null or p_trigger is null or p_trigger not in ('schedule','manual','recovery','quality') then
  raise exception 'Invalid refresh run';
 end if;
 select * into guard from legal_refresh_control where singleton for update;
 if guard.lease_until>now() and guard.owner is distinct from p_owner then
  return jsonb_build_object('claimed',false,'reason','busy','run_id',guard.run_id);
 end if;
 select * into run from legal_refresh_runs where run_key=p_run_key;
 if found and run.status in ('success','partial','failed') then
  return jsonb_build_object('claimed',false,'reason','finished','run_id',run.id);
 end if;
 if guard.run_id is not null and guard.lease_until<=now() then
  update legal_refresh_runs set status='interrupted',finished_at=now(),error_code='lease_expired'
   where id=guard.run_id and status='running';
 end if;
 insert into legal_refresh_runs(run_key,trigger) values(p_run_key,p_trigger)
 on conflict(run_key) do update set status='running',finished_at=null,error_code=null,heartbeat_at=now()
 returning * into run;
 update legal_refresh_control set run_id=run.id,owner=p_owner,lease_until=now()+interval '30 minutes' where singleton;
 return jsonb_build_object('claimed',true,'run_id',run.id);
end $$;

create function public.aurora_legal_refresh_heartbeat(p_run_id uuid,p_owner uuid)
returns boolean language plpgsql security invoker set search_path=public,pg_catalog as $$
begin
 update legal_refresh_control set lease_until=now()+interval '30 minutes'
 where singleton and run_id=p_run_id and owner=p_owner and lease_until>now();
 if not found then return false; end if;
 update legal_refresh_runs set heartbeat_at=now() where id=p_run_id and status='running';
 return found;
end $$;

create function public.aurora_legal_refresh_finish(p_run_id uuid,p_owner uuid,p_status text,p_summary jsonb,p_error_code text default null)
returns boolean language plpgsql security invoker set search_path=public,pg_catalog as $$
declare guard legal_refresh_control%rowtype;
begin
 if p_status is null or p_status not in ('success','partial','failed') or jsonb_typeof(p_summary) is distinct from 'object' then raise exception 'Invalid result'; end if;
 select * into guard from legal_refresh_control where singleton for update;
 if guard.run_id is distinct from p_run_id or guard.owner is distinct from p_owner or guard.lease_until<=now() then return false; end if;
 update legal_refresh_runs set status=p_status,summary=p_summary,error_code=left(p_error_code,120),finished_at=now(),heartbeat_at=now()
 where id=p_run_id and status='running';
 if not found then return false; end if;
 update legal_refresh_control set run_id=null,owner=null,lease_until='-infinity' where singleton;
 return true;
end $$;

create function public.aurora_legal_refresh_record(p_run_id uuid,p_owner uuid,p_source_id uuid,p_outcome text,
 p_document_id uuid default null,p_hash text default null,p_details jsonb default '{}',p_error_code text default null)
returns boolean language plpgsql security invoker set search_path=public,pg_catalog as $$
declare source legal_refresh_sources%rowtype; failures integer; original_path text;
begin
 -- Lock the lease for the whole checkpoint transaction, so a replacement worker
 -- cannot commit a source result after this owner's lease was superseded.
 perform 1 from legal_refresh_control where singleton and run_id=p_run_id and owner=p_owner and lease_until>now() for update;
 if not found then return false; end if;
 select * into source from legal_refresh_sources where id=p_source_id for update;
 if not found then raise exception 'Unknown refresh source'; end if;
 if p_outcome is null or p_outcome not in ('imported','unchanged','index_checked','retry','blocked') or jsonb_typeof(p_details) is distinct from 'object' then raise exception 'Invalid source result'; end if;
 if p_document_id is not null and not exists(select 1 from legal_documents where id=p_document_id and content_hash=p_hash
   and (source_url=source.source_url or (p_outcome='unchanged' and source_url=p_details->>'alias_of'))) then
  raise exception 'Result does not match archived original';
 end if;
 if p_outcome in ('imported','unchanged') and p_document_id is null then raise exception 'Original required'; end if;
 if p_document_id is not null then
  select storage_path into original_path from legal_documents where id=p_document_id;
 elsif p_details->>'original_verified'='true' then
  original_path:=p_details->>'storage_path';
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or original_path is null or
    original_path not in ('legal-raw/originals/'||left(p_hash,2)||'/'||p_hash||'.pdf','legal-raw/originals/'||left(p_hash,2)||'/'||p_hash||'.html') then
   raise exception 'Invalid archived original path';
  end if;
 end if;
 insert into legal_refresh_events(run_id,source_id,source_url,outcome,document_id,content_hash,details)
 values(p_run_id,p_source_id,source.source_url,p_outcome,p_document_id,p_hash,p_details)
 on conflict(run_id,source_id) do nothing;
 if not found then return true; end if;
 failures:=case when p_outcome in ('retry','blocked') then source.consecutive_failures+1 else 0 end;
 update legal_refresh_sources set status=p_outcome,last_checked_at=now(),consecutive_failures=failures,
  last_success_at=case when p_outcome in ('imported','unchanged','index_checked') then now() else last_success_at end,
  last_archived_at=case when p_outcome='imported' then now() when p_outcome='unchanged' then coalesce(last_archived_at,(select fetched_at from legal_documents where id=p_document_id)) else last_archived_at end,
  last_original_archived_at=case when original_path is not null and last_original_hash is distinct from p_hash then now() else last_original_archived_at end,
  last_original_storage_path=coalesce(original_path,last_original_storage_path),
  last_original_hash=case when original_path is not null then p_hash else last_original_hash end,
  last_hash=case when p_outcome in ('imported','unchanged','index_checked') then p_hash else last_hash end,
  last_document_id=coalesce(p_document_id,last_document_id),error_code=left(p_error_code,120),
  next_attempt_at=case when p_outcome='blocked' then null when p_outcome='retry' then now()+make_interval(mins=>least(1440,15*(2^least(failures,7))::integer)) else now()+interval '24 hours' end
 where id=p_source_id;
 return true;
end $$;

create function public.aurora_legal_write_quality(p_document_id uuid,p_hash text,p_quality jsonb,p_pages jsonb)
returns integer language plpgsql security invoker set search_path=public,pg_catalog as $$
declare original legal_documents%rowtype; rebuilt text; derived text; n integer; distinct_n integer; first_page integer; last_page integer;
begin
 select * into original from legal_documents where id=p_document_id for share;
 if not found or original.content_hash is distinct from p_hash then raise exception 'Original changed or absent'; end if;
 if jsonb_typeof(p_pages) is distinct from 'array' or jsonb_typeof(p_quality) is distinct from 'object' then raise exception 'Invalid quality payload'; end if;
 select count(*),count(distinct (value->>'page_number')::integer),min((value->>'page_number')::integer),max((value->>'page_number')::integer),
 string_agg(value->>'text',E'\n\f\n' order by (value->>'page_number')::integer),
 string_agg(value->>'search_text',E'\n\f\n' order by (value->>'page_number')::integer)
 into n,distinct_n,first_page,last_page,rebuilt,derived from jsonb_array_elements(p_pages);
 if n not between 1 and 1500 or distinct_n<>n or first_page<>1 or last_page<>n or rebuilt is distinct from original.full_text then
  raise exception 'Pages must reconstruct the unchanged original';
 end if;
 if (p_quality->>'pages_count')::integer is distinct from n or derived is distinct from p_quality->>'search_text' then raise exception 'Derived pages differ'; end if;
 insert into legal_document_quality(id,source_content_hash,search_text,pages_count,flagged_pages,missing_metadata,issues,analyzer_version)
 values(p_document_id,p_hash,p_quality->>'search_text',n,
  array(select value::integer from jsonb_array_elements_text(coalesce(p_quality->'flagged_pages','[]'))),
  array(select value from jsonb_array_elements_text(coalesce(p_quality->'missing_metadata','[]'))),
  coalesce(p_quality->'issues','[]'),(p_quality->>'analyzer_version')::integer)
 on conflict(id) do update set source_content_hash=excluded.source_content_hash,search_text=excluded.search_text,
  pages_count=excluded.pages_count,flagged_pages=excluded.flagged_pages,missing_metadata=excluded.missing_metadata,
  issues=excluded.issues,checked_at=now(),analyzer_version=excluded.analyzer_version;
 insert into legal_document_pages(document_id,page_number,text,search_text,ocr_applied,characters,issues)
 select p_document_id,(value->>'page_number')::integer,value->>'text',value->>'search_text',
  (value->>'ocr_applied')::boolean,char_length(value->>'text'),coalesce(value->'issues','[]') from jsonb_array_elements(p_pages)
 on conflict(document_id,page_number) do update set text=excluded.text,search_text=excluded.search_text,
  ocr_applied=excluded.ocr_applied,characters=excluded.characters,issues=excluded.issues;
 return n;
end $$;

revoke all on function public.aurora_legal_refresh_begin(text,uuid,text),public.aurora_legal_refresh_heartbeat(uuid,uuid),
 public.aurora_legal_refresh_finish(uuid,uuid,text,jsonb,text),public.aurora_legal_refresh_record(uuid,uuid,uuid,text,uuid,text,jsonb,text),public.aurora_legal_write_quality(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.aurora_legal_refresh_begin(text,uuid,text),public.aurora_legal_refresh_heartbeat(uuid,uuid),
 public.aurora_legal_refresh_finish(uuid,uuid,text,jsonb,text),public.aurora_legal_refresh_record(uuid,uuid,uuid,text,uuid,text,jsonb,text),public.aurora_legal_write_quality(uuid,text,jsonb,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
