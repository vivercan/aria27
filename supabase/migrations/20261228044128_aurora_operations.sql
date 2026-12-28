begin;
-- Workflow metadata is additive. Historical stage age stays unknown until a change is observed.
alter table public.aurora_candidates add column assigned_account_id uuid,
 add column follow_up_on date, add column stage_entered_at timestamptz;
alter table public.aurora_candidates add foreign key(workspace_id,assigned_account_id)
 references public.aurora_accounts(workspace_id,id);
alter table public.aurora_vacancies add column assigned_account_id uuid,
 add column document_checklist jsonb not null default '[]'::jsonb
 check(jsonb_typeof(document_checklist)='array' and jsonb_array_length(document_checklist)<=40);
alter table public.aurora_vacancies add foreign key(workspace_id,assigned_account_id)
 references public.aurora_accounts(workspace_id,id);
create index aurora_candidates_follow_up on public.aurora_candidates(workspace_id,follow_up_on)
 where follow_up_on is not null;
create index aurora_candidates_assigned on public.aurora_candidates(workspace_id,assigned_account_id);
create index aurora_vacancies_assigned on public.aurora_vacancies(workspace_id,assigned_account_id);
create function public.aurora_track_candidate_stage() returns trigger language plpgsql
 security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then new.stage_entered_at:=clock_timestamp();
 elsif new.stage is distinct from old.stage then new.stage_entered_at:=clock_timestamp();
 else new.stage_entered_at:=old.stage_entered_at;
 end if;
 return new;
end $$;
revoke all on function public.aurora_track_candidate_stage() from public,anon,authenticated;
grant execute on function public.aurora_track_candidate_stage() to service_role;
create trigger aurora_candidate_stage before insert or update on public.aurora_candidates
 for each row execute function public.aurora_track_candidate_stage();

alter table public.aurora_documents add column expires_on date, add column supersedes_id uuid;
alter table public.aurora_documents add foreign key(workspace_id,supersedes_id)
 references public.aurora_documents(workspace_id,id);
alter table public.aurora_documents add check(supersedes_id is null or supersedes_id<>id);
create unique index aurora_document_one_successor on public.aurora_documents(workspace_id,supersedes_id)
 where supersedes_id is not null;
create index aurora_document_expiry on public.aurora_documents(workspace_id,expires_on)
 where expires_on is not null;
create function public.aurora_check_document_version() returns trigger language plpgsql
 security invoker set search_path='' as $$
declare previous public.aurora_documents;
begin
 if tg_op='UPDATE' and (new.supersedes_id is distinct from old.supersedes_id
  or new.storage_path is distinct from old.storage_path or new.content_sha256 is distinct from old.content_sha256
  or new.workspace_id is distinct from old.workspace_id
  or new.candidate_id is distinct from old.candidate_id or new.person_id is distinct from old.person_id
  or new.evaluation_id is distinct from old.evaluation_id) then
  raise exception 'Original links and content are immutable';
 end if;
 if new.supersedes_id is not null then
  select * into previous from public.aurora_documents where workspace_id=new.workspace_id and id=new.supersedes_id;
  if not found or previous.candidate_id is distinct from new.candidate_id
   or previous.person_id is distinct from new.person_id or previous.evaluation_id is distinct from new.evaluation_id then
   raise exception 'A version must belong to the same dossier';
  end if;
 end if;
 return new;
end $$;
revoke all on function public.aurora_check_document_version() from public,anon,authenticated;
grant execute on function public.aurora_check_document_version() to service_role;
create trigger aurora_document_version before insert or update on public.aurora_documents
 for each row execute function public.aurora_check_document_version();

create table public.aurora_agenda (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.aurora_workspaces(id),
 title text not null check(length(trim(title)) between 1 and 200),
 kind text not null check(kind in ('entrevista','evaluacion','seguimiento')),
 starts_at timestamptz not null, ends_at timestamptz,
 status text not null default 'programado' check(status in ('programado','completado','cancelado')),
 candidate_id uuid, vacancy_id uuid, assigned_account_id uuid,
 notes text not null default '' check(length(notes)<=4000),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 created_by text not null, updated_by text not null,
 check(ends_at is null or ends_at>=starts_at), unique(workspace_id,id),
 foreign key(workspace_id,candidate_id) references public.aurora_candidates(workspace_id,id),
 foreign key(workspace_id,vacancy_id) references public.aurora_vacancies(workspace_id,id),
 foreign key(workspace_id,assigned_account_id) references public.aurora_accounts(workspace_id,id)
);
create index aurora_agenda_schedule on public.aurora_agenda(workspace_id,starts_at,status);
create index aurora_agenda_candidate on public.aurora_agenda(workspace_id,candidate_id);
create index aurora_agenda_vacancy on public.aurora_agenda(workspace_id,vacancy_id);
create index aurora_agenda_assigned on public.aurora_agenda(workspace_id,assigned_account_id);
create trigger aurora_touch before update on public.aurora_agenda for each row execute function public.aurora_touch();
create trigger aurora_audit after insert or update on public.aurora_agenda for each row execute function public.aurora_record_audit();

create table public.aurora_drafts (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.aurora_workspaces(id),
 principal_key text not null check(length(principal_key) between 1 and 150),
 draft_key text not null check(length(draft_key) between 1 and 150),
 resource text not null check(resource in ('candidates','vacancies','people','cases','evaluations','time_entries')),
 record_id uuid, record_version timestamptz, request_id uuid not null,
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=150000),
 revision integer not null default 1 check(revision>0), saved_at timestamptz not null default now(),
 cleared_at timestamptz, unique(workspace_id,principal_key,draft_key)
);
create index aurora_drafts_owner on public.aurora_drafts(workspace_id,principal_key,saved_at desc);
create function public.aurora_save_draft(p_workspace uuid,p_principal text,p_key text,p_resource text,
 p_record uuid,p_version timestamptz,p_request uuid,p_values jsonb,p_revision integer) returns public.aurora_drafts
 language plpgsql security invoker set search_path='' as $$
declare result public.aurora_drafts;
begin
 if p_revision=0 then
  insert into public.aurora_drafts(workspace_id,principal_key,draft_key,resource,record_id,record_version,request_id,payload)
  values(p_workspace,p_principal,p_key,p_resource,p_record,p_version,p_request,p_values)
  on conflict(workspace_id,principal_key,draft_key) do nothing returning * into result;
 else
  update public.aurora_drafts set payload=p_values,record_version=p_version,request_id=p_request,revision=revision+1,
   saved_at=clock_timestamp(),cleared_at=null
  where workspace_id=p_workspace and principal_key=p_principal and draft_key=p_key and revision=p_revision
   and resource=p_resource and record_id is not distinct from p_record returning * into result;
 end if;
 if result.id is null then raise exception 'Draft changed in another window' using errcode='40001'; end if;
 return result;
end $$;
revoke all on function public.aurora_save_draft(uuid,text,text,text,uuid,timestamptz,uuid,jsonb,integer) from public,anon,authenticated;
grant execute on function public.aurora_save_draft(uuid,text,text,text,uuid,timestamptz,uuid,jsonb,integer) to service_role;
do $$ declare t text; begin
 foreach t in array array['aurora_agenda','aurora_drafts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on public.%I to service_role',t);
 end loop;
end $$;

create index aurora_candidates_email_normalized on public.aurora_candidates(workspace_id,lower(trim(email))) where email<>'';
create index aurora_candidates_phone_normalized on public.aurora_candidates(workspace_id,regexp_replace(phone,'[^0-9]','','g')) where phone<>'';
create function public.aurora_candidate_duplicates(p_workspace uuid,p_email text,p_phone text,p_exclude uuid)
 returns table(id uuid,full_name text,email text,phone text,stage text) language sql stable
 security invoker set search_path='' as $$
 select c.id,c.full_name,c.email,c.phone,c.stage from public.aurora_candidates c
 where c.workspace_id=p_workspace and (p_exclude is null or c.id<>p_exclude)
 and ((p_email<>'' and lower(trim(c.email))=lower(trim(p_email)))
  or (length(p_phone)>=7 and regexp_replace(c.phone,'[^0-9]','','g')=p_phone))
 order by c.created_at desc,c.id limit 21;
$$;
revoke all on function public.aurora_candidate_duplicates(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.aurora_candidate_duplicates(uuid,text,text,uuid) to service_role;

create function public.aurora_operations_attention(p_workspace uuid,p_today date,p_until date)
 returns table(id text,kind text,title text,date text,overdue boolean,record_id uuid)
 language sql stable security invoker set search_path='' as $$
 select a.id,a.kind,a.title,a.due_on::text,a.due_on<p_today,a.record_id from (
 select 'candidate:'||c.id::text id,'candidate'::text kind,c.full_name title,c.follow_up_on due_on,c.id record_id
 from public.aurora_candidates c where c.workspace_id=p_workspace and c.follow_up_on<=p_until and c.stage not in ('contratado','archivado')
 union all
 select 'case:'||c.id::text,'case',c.title,c.due_date,c.id from public.aurora_cases c
 where c.workspace_id=p_workspace and c.due_date<=p_until and c.status not in ('resuelto','archivado')
 union all
 select 'evaluation:'||e.id::text,'evaluation','Evaluación: '||c.full_name,e.scheduled_on,e.id
 from public.aurora_evaluations e join public.aurora_candidates c on c.id=e.candidate_id and c.workspace_id=e.workspace_id
 where e.workspace_id=p_workspace and e.scheduled_on<=p_until and e.status not in ('completado','cancelado')
 union all
 select 'document:'||d.id::text,'document',d.name,d.expires_on,d.id from public.aurora_documents d
 where d.workspace_id=p_workspace and d.expires_on<=p_until and not exists
 (select 1 from public.aurora_documents v where v.workspace_id=d.workspace_id and v.supersedes_id=d.id)
 union all
 select 'agenda:'||a.id::text,'agenda',a.title,(a.starts_at at time zone 'America/Mexico_City')::date,a.id
 from public.aurora_agenda a where a.workspace_id=p_workspace and a.status='programado'
 and a.starts_at<((p_until+1)::timestamp at time zone 'America/Mexico_City')
 ) a order by a.due_on,a.kind,a.id;
$$;
revoke all on function public.aurora_operations_attention(uuid,date,date) from public,anon,authenticated;
grant execute on function public.aurora_operations_attention(uuid,date,date) to service_role;

create function public.aurora_document_versions(p_workspace uuid,p_document uuid)
 returns setof public.aurora_documents language sql stable security invoker set search_path='' as $$
 with recursive parents as (
 select d.id,d.supersedes_id from public.aurora_documents d where d.workspace_id=p_workspace and d.id=p_document
 union all select d.id,d.supersedes_id from public.aurora_documents d join parents p on p.supersedes_id=d.id where d.workspace_id=p_workspace
 ), versions as (
 select d.* from public.aurora_documents d join parents p on p.id=d.id where d.workspace_id=p_workspace and p.supersedes_id is null
 union all select d.* from public.aurora_documents d join versions v on d.supersedes_id=v.id where d.workspace_id=p_workspace
 ) select * from versions order by created_at,id;
$$;
revoke all on function public.aurora_document_versions(uuid,uuid) from public,anon,authenticated;
grant execute on function public.aurora_document_versions(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
