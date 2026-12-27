-- Additive company isolation. Existing rows, sessions and ARIA integration keep their workspace.
create table public.aurora_workspaces (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 200),
 legacy boolean not null default false, active boolean not null default true, created_at timestamptz not null default now()
);
create unique index aurora_one_legacy_workspace on public.aurora_workspaces(legacy) where legacy;
insert into public.aurora_workspaces(id,name,legacy)
 select tenant_id,'Aurora',true from public.aurora_integration_settings where workspace_key='aurora';
create function public.aurora_default_workspace() returns uuid language sql stable security invoker set search_path='' as $$
 select id from public.aurora_workspaces where legacy
$$;
revoke all on function public.aurora_default_workspace() from public,anon,authenticated;
grant execute on function public.aurora_default_workspace() to service_role;

create table public.aurora_accounts (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.aurora_workspaces(id),
 username text not null unique check(username=lower(username) and username ~ '^[a-z0-9][a-z0-9._@+-]{2,119}$' and username<>'aurora'),
 name text not null check(length(trim(name)) between 1 and 200), role text not null check(role in ('admin','editor','viewer')),
 password_hash text, active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(workspace_id,id)
);
create table public.aurora_account_invites (
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'), account_id uuid not null references public.aurora_accounts(id),
 expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now(), check(expires_at>created_at)
);
alter table public.aurora_sessions add column workspace_id uuid not null default public.aurora_default_workspace() references public.aurora_workspaces(id);
alter table public.aurora_sessions add column account_id uuid;
alter table public.aurora_sessions add constraint aurora_session_account_workspace foreign key(workspace_id,account_id) references public.aurora_accounts(workspace_id,id);

do $$ declare t text; begin
 foreach t in array array['aurora_vacancies','aurora_candidates','aurora_evaluations','aurora_people','aurora_cases','aurora_time_entries','aurora_documents','aurora_audit','aurora_chat','aurora_workspace_settings','aurora_templates','aurora_communications'] loop
  execute format('alter table public.%I add column workspace_id uuid not null default public.aurora_default_workspace() references public.aurora_workspaces(id)',t);
  execute format('create index on public.%I(workspace_id)',t);
  if t <> 'aurora_audit' then execute format('alter table public.%I add unique(workspace_id,id)',t); end if;
 end loop;
end $$;
alter table public.aurora_workspace_settings drop constraint aurora_workspace_settings_key_key;
alter table public.aurora_workspace_settings add unique(workspace_id,key);
alter table public.aurora_candidates add foreign key(workspace_id,vacancy_id) references public.aurora_vacancies(workspace_id,id);
alter table public.aurora_evaluations add foreign key(workspace_id,candidate_id) references public.aurora_candidates(workspace_id,id);
alter table public.aurora_cases add foreign key(workspace_id,person_id) references public.aurora_people(workspace_id,id);
alter table public.aurora_time_entries add foreign key(workspace_id,person_id) references public.aurora_people(workspace_id,id);
alter table public.aurora_documents add foreign key(workspace_id,candidate_id) references public.aurora_candidates(workspace_id,id);
alter table public.aurora_documents add foreign key(workspace_id,person_id) references public.aurora_people(workspace_id,id);
alter table public.aurora_documents add foreign key(workspace_id,evaluation_id) references public.aurora_evaluations(workspace_id,id);
alter table public.aurora_communications add foreign key(workspace_id,candidate_id) references public.aurora_candidates(workspace_id,id);

create or replace function public.aurora_record_audit() returns trigger language plpgsql set search_path='' as $$
begin
 insert into public.aurora_audit(table_name,record_id,action,actor,previous_time_entry,workspace_id)
 values(tg_table_name,new.id,tg_op,new.updated_by,case when tg_table_name='aurora_time_entries' and tg_op='UPDATE' then to_jsonb(old) else null end,new.workspace_id);
 return new;
end $$;
create function public.aurora_redeem_account_invite(p_hash text,p_password text) returns uuid language plpgsql security invoker set search_path='' as $$
declare aid uuid;
begin
 if p_password !~ '^scrypt\$131072\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{128}$' then raise exception 'Invalid password encoding'; end if;
 update public.aurora_account_invites set used_at=clock_timestamp()
 where token_hash=p_hash and used_at is null and expires_at>clock_timestamp()
 returning account_id into aid;
 if aid is null then return null; end if;
 update public.aurora_accounts set password_hash=p_password,updated_at=clock_timestamp() where id=aid and active;
 if not found then raise exception 'Account unavailable'; end if;
 update public.aurora_sessions set revoked_at=clock_timestamp() where account_id=aid and revoked_at is null;
 update public.aurora_account_invites set used_at=clock_timestamp() where account_id=aid and used_at is null;
 return aid;
end $$;
revoke all on function public.aurora_redeem_account_invite(text,text) from public,anon,authenticated;
grant execute on function public.aurora_redeem_account_invite(text,text) to service_role;

do $$ declare t text; begin
 foreach t in array array['aurora_workspaces','aurora_accounts','aurora_account_invites'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on public.%I to service_role',t);
 end loop;
end $$;
notify pgrst,'reload schema';
create function public.aurora_create_workspace(p_name text,p_actor text) returns uuid language plpgsql security invoker set search_path='' as $$
declare wid uuid;
begin
 insert into public.aurora_workspaces(name) values(p_name) returning id into wid;
 insert into public.aurora_workspace_settings(workspace_id,created_by,updated_by) values(wid,p_actor,p_actor);
 return wid;
end $$;
create function public.aurora_issue_account_invite(p_account uuid,p_hash text,p_expires timestamptz,p_actor text) returns void language plpgsql security invoker set search_path='' as $$
declare wid uuid;
begin
 select workspace_id into wid from public.aurora_accounts where id=p_account and active for update;
 if wid is null or p_expires>now()+interval '25 hours' or p_expires<=now() then raise exception 'Account unavailable'; end if;
 update public.aurora_account_invites set used_at=clock_timestamp() where account_id=p_account and used_at is null;
 insert into public.aurora_account_invites(token_hash,account_id,expires_at) values(p_hash,p_account,p_expires);
 insert into public.aurora_audit(workspace_id,table_name,record_id,action,actor) values(wid,'aurora_accounts',p_account,'INVITE',p_actor);
end $$;
create function public.aurora_change_account(p_workspace uuid,p_account uuid,p_role text,p_active boolean,p_actor text) returns boolean language plpgsql security invoker set search_path='' as $$
declare existing public.aurora_accounts; is_legacy boolean;
begin
 select legacy into is_legacy from public.aurora_workspaces where id=p_workspace for update;
 select * into existing from public.aurora_accounts where id=p_account and workspace_id=p_workspace for update;
 if not found then return false; end if;
 if not is_legacy and existing.active and existing.role='admin' and (not p_active or p_role<>'admin')
 and not exists(select 1 from public.aurora_accounts where workspace_id=p_workspace and id<>p_account and role='admin' and active and password_hash is not null) then
  raise exception 'Keep an active administrator';
 end if;
 update public.aurora_accounts set role=p_role,active=p_active,updated_at=clock_timestamp() where id=p_account;
 update public.aurora_sessions set revoked_at=clock_timestamp() where account_id=p_account and revoked_at is null;
 insert into public.aurora_audit(workspace_id,table_name,record_id,action,actor) values(p_workspace,'aurora_accounts',p_account,'PERMISSION',p_actor);
 return true;
end $$;
revoke all on function public.aurora_create_workspace(text,text),public.aurora_issue_account_invite(uuid,text,timestamptz,text),public.aurora_change_account(uuid,uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.aurora_create_workspace(text,text),public.aurora_issue_account_invite(uuid,text,timestamptz,text),public.aurora_change_account(uuid,uuid,text,boolean,text) to service_role;
notify pgrst,'reload schema';

alter table public.aurora_documents add column content_sha256 text check(content_sha256 ~ '^[a-f0-9]{64}$');
