create table public.aurora_sourcing_leads (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null default public.aurora_default_workspace() references public.aurora_workspaces(id),
 full_name text not null check(length(trim(full_name)) between 1 and 200), professional_title text not null default '' check(length(professional_title)<=200),
 location text not null default '' check(length(location)<=150), source_url text not null check(source_url ~ '^https://' and length(source_url)<=2000),
 captured_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '90 days',
 candidate_id uuid, consent_reference text, consent_date date, created_by text not null, updated_by text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(workspace_id,source_url), foreign key(workspace_id,candidate_id) references public.aurora_candidates(workspace_id,id)
);
create index on public.aurora_sourcing_leads(workspace_id,expires_at);
create table public.aurora_external_connections (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null default public.aurora_default_workspace() references public.aurora_workspaces(id),
 institution text not null check(institution in ('imss','infonavit','cfcrl','psicometria','socioeconomico')),
 responsible text not null default '' check(length(responsible)<=200), reference text not null default '' check(length(reference)<=1500),
 status text not null default 'pendiente' check(status in ('pendiente','en_tramite','documentado')), checked_on date,
 created_by text not null, updated_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(workspace_id,institution), check(status<>'documentado' or (length(trim(reference))>0 and length(trim(responsible))>0 and checked_on is not null))
);
do $$ declare t text; begin
 foreach t in array array['aurora_sourcing_leads','aurora_external_connections'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on public.%I to service_role',t);
  execute format('create trigger aurora_touch before update on public.%I for each row execute function public.aurora_touch()',t);
  execute format('create trigger aurora_audit after insert or update on public.%I for each row execute function public.aurora_record_audit()',t);
 end loop;
end $$;
grant delete on public.aurora_sourcing_leads to service_role;
create function public.aurora_convert_lead(p_workspace uuid,p_lead uuid,p_consent text,p_date date,p_actor text) returns uuid language plpgsql security invoker set search_path='' as $$
declare item public.aurora_sourcing_leads; cid uuid;
begin
 if length(trim(p_consent)) not between 1 and 1000 or p_date is null or p_date>(now() at time zone 'America/Mexico_City')::date then raise exception 'Document consent'; end if;
 select * into item from public.aurora_sourcing_leads where workspace_id=p_workspace and id=p_lead and expires_at>now() for update;
 if not found then return null; end if;
 if item.candidate_id is not null then return item.candidate_id; end if;
 insert into public.aurora_candidates(workspace_id,full_name,desired_role,location,source,notes,created_by,updated_by)
 values(p_workspace,item.full_name,item.professional_title,item.location,left(item.source_url,300),
 'Perfil profesional público: '||item.source_url||E'\nAutorización para incorporarse al proceso: '||p_consent||' · '||p_date::text,p_actor,p_actor) returning id into cid;
 update public.aurora_sourcing_leads set candidate_id=cid,consent_reference=p_consent,consent_date=p_date,updated_by=p_actor where id=p_lead;
 return cid;
end $$;
revoke all on function public.aurora_convert_lead(uuid,uuid,text,date,text) from public,anon,authenticated;
grant execute on function public.aurora_convert_lead(uuid,uuid,text,date,text) to service_role;

-- A single statement snapshot; never exports credentials, sessions, biometric secrets or global catalogs.
create function public.aurora_export_workspace(p_workspace uuid) returns jsonb language plpgsql stable security invoker set search_path='' set statement_timeout='15s' as $$
declare estimated bigint; result jsonb='{}'::jsonb; t text; rows jsonb; n bigint;
begin
 foreach t in array array['aurora_vacancies','aurora_candidates','aurora_evaluations','aurora_people','aurora_cases','aurora_time_entries','aurora_documents','aurora_audit','aurora_chat','aurora_workspace_settings','aurora_templates','aurora_communications','aurora_sourcing_leads','aurora_external_connections'] loop
  execute format('select count(*) from public.%I where workspace_id=$1',t) into n using p_workspace;
  if n>10000 then raise exception 'Export exceeds interactive limit'; end if;
  execute format('select coalesce(sum(octet_length(to_jsonb(r)::text)),0) from public.%I r where workspace_id=$1',t) into estimated using p_workspace;
  if estimated+octet_length(result::text)>3000000 then raise exception 'Export exceeds interactive limit'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(r)-''workspace_id''-''storage_path''),''[]''::jsonb) from (select * from public.%I where workspace_id=$1 order by id) r',t) into rows using p_workspace;
  result=result||jsonb_build_object(t,rows);
  if octet_length(result::text)>3000000 then raise exception 'Export exceeds interactive limit'; end if;
 end loop;
 return result;
end $$;
revoke all on function public.aurora_export_workspace(uuid) from public,anon,authenticated;
grant execute on function public.aurora_export_workspace(uuid) to service_role;
notify pgrst,'reload schema';
