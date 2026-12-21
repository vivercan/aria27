-- WP1: private ARIA bridge. Existing HR records still belong to one workspace.
-- The tenant is resolved on the server, never accepted from the browser.
create table public.aurora_integration_settings (
 tenant_id uuid primary key default gen_random_uuid(),
 workspace_key text not null unique check(workspace_key = 'aurora'),
 aria_base_url text not null default 'https://aria.jjcrm27.com',
 aria_api_key_id uuid references vault.secrets(id),
 enabled boolean not null default false,
 auto_sync boolean not null default false,
 last_success_at timestamptz,
 last_error_code text,
 next_retry_at timestamptz,
 created_at timestamptz not null default now()
);
insert into public.aurora_integration_settings(workspace_key) values('aurora');
create table public.aurora_employee_links (
 tenant_id uuid not null references public.aurora_integration_settings(tenant_id),
 aria_employee_id uuid not null references public.employees(id),
 aurora_person_id uuid not null references public.aurora_people(id),
 created_at timestamptz not null default now(),
 primary key(tenant_id,aria_employee_id), unique(tenant_id,aurora_person_id)
);
create table public.aurora_sync_runs (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.aurora_integration_settings(tenant_id),
 date_from date not null, date_to date not null,
 status text not null default 'running' check(status in ('running','success','failed')),
 attempt integer not null default 1 check(attempt between 1 and 3),
 inserted integer not null default 0, updated integer not null default 0,
 unchanged integer not null default 0, pending integer not null default 0,
 error_code text, started_at timestamptz not null default now(), finished_at timestamptz,
 check(date_to >= date_from and date_to - date_from <= 30)
);
create index on public.aurora_sync_runs(tenant_id,started_at desc);
create table public.aurora_attendance_imports (
 tenant_id uuid not null references public.aurora_integration_settings(tenant_id),
 aria_attendance_id uuid not null references public.asistencias(id),
 time_entry_id uuid not null unique references public.aurora_time_entries(id),
 source_snapshot jsonb not null,
 last_written_at timestamptz not null,
 primary key(tenant_id,aria_attendance_id)
);
create table public.aurora_sync_issues (
 tenant_id uuid not null references public.aurora_integration_settings(tenant_id),
 aria_attendance_id uuid not null references public.asistencias(id),
 reason text not null check(reason in ('employee_not_linked','missing_entry','manual_entry_conflict','manual_edit_conflict')),
 last_seen_at timestamptz not null default now(), resolved_at timestamptz,
 primary key(tenant_id,aria_attendance_id)
);
create table public.aurora_attendance_events (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.aurora_integration_settings(tenant_id),
 aria_employee_id uuid not null references public.employees(id),
 occurred_at timestamptz not null, event_type text not null check(event_type in ('entry','exit')),
 source text not null check(source in ('aria','reader')),
 created_at timestamptz not null default now(),
 unique(tenant_id,aria_employee_id,occurred_at,event_type)
);
create table public.aurora_biometric_readers (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.aurora_integration_settings(tenant_id),
 name text not null check(length(name) between 1 and 80),
 vendor text not null check(vendor in ('generic','zkteco','hikvision','suprema','anviz')),
 model text not null default '',
 secret_id uuid not null references vault.secrets(id),
 enabled boolean not null default true,
 test_mode boolean not null default true check(test_mode),
 created_at timestamptz not null default now(), last_received_at timestamptz
);
create index on public.aurora_biometric_readers(tenant_id);
create table public.aurora_reader_receipts (
 reader_id uuid not null references public.aurora_biometric_readers(id),
 event_id text not null check(length(event_id) between 1 and 128),
 body_hash text not null check(body_hash ~ '^[a-f0-9]{64}$'),
 event jsonb not null,
 test_mode boolean not null default true check(test_mode),
 received_at timestamptz not null default now(),
 primary key(reader_id,event_id)
);

do $$ declare t text; begin
 foreach t in array array['aurora_integration_settings','aurora_employee_links','aurora_sync_runs',
 'aurora_attendance_imports','aurora_sync_issues','aurora_attendance_events','aurora_biometric_readers','aurora_reader_receipts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on public.%I to service_role',t);
 end loop;
end $$;

-- Secret access is confined to these service-role RPCs; no Vault grants to clients.
create function public.aurora_configure_aria(p_tenant uuid,p_url text,p_enabled boolean,p_auto boolean,p_key text default null)
returns void language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 select aria_api_key_id into sid from public.aurora_integration_settings where tenant_id=p_tenant for update;
 if not found then raise exception 'Unknown workspace'; end if;
 if p_url !~ '^https://[^/ ]+' or length(p_url)>300 then raise exception 'Invalid URL'; end if;
 if p_key is not null then
  if length(p_key)<16 or length(p_key)>4096 then raise exception 'Invalid secret'; end if;
  if sid is null then
   select vault.create_secret(p_key,null,'Aurora ARIA integration secret') into sid;
  else perform vault.update_secret(sid,p_key); end if;
 end if;
 update public.aurora_integration_settings set aria_base_url=p_url,enabled=p_enabled,auto_sync=p_auto,aria_api_key_id=sid where tenant_id=p_tenant;
end $$;

-- Links are immutable here. Correcting a used link requires an explicit data migration.
create function public.aurora_link_employee(p_tenant uuid,p_employee uuid,p_person uuid default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare e record; pid uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_tenant::text,0));
 if not exists(select 1 from public.aurora_integration_settings where tenant_id=p_tenant) then raise exception 'Unknown workspace'; end if;
 select aurora_person_id into pid from public.aurora_employee_links where tenant_id=p_tenant and aria_employee_id=p_employee;
 if found then
  if p_person is not null and p_person<>pid then raise exception 'Employee already linked'; end if;
  return pid;
 end if;
 select id,full_name,position,department from public.employees where id=p_employee into e;
 if not found then raise exception 'Unknown employee'; end if;
 pid:=p_person;
 if pid is null then
  insert into public.aurora_people(full_name,position,department,notes,created_by,updated_by)
   values(e.full_name,coalesce(nullif(e.position,''),'Puesto por completar'),coalesce(e.department,''),'Vinculado por identificador de ARIA. Revisar los datos del expediente.','aria_sync','aria_sync') returning id into pid;
 end if;
 insert into public.aurora_employee_links(tenant_id,aria_employee_id,aurora_person_id) values(p_tenant,p_employee,pid);
 return pid;
end $$;

-- One transaction per bounded run. Keeps manual entries and audited corrections intact.
create function public.aurora_sync_attendance(p_tenant uuid,p_run uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare run public.aurora_sync_runs%rowtype; r record; imp public.aurora_attendance_imports%rowtype;
 snap jsonb; stamp timestamptz; tid uuid; reason text;
 n_insert integer:=0; n_update integer:=0; n_same integer:=0; n_pending integer:=0;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_tenant::text,0));
 if not exists(select 1 from public.aurora_integration_settings where tenant_id=p_tenant and enabled) then raise exception 'Integration disabled'; end if;
 select * into run from public.aurora_sync_runs where id=p_run and tenant_id=p_tenant for update;
 if not found then raise exception 'Unknown run'; end if;
 if run.status='success' then return pg_catalog.to_jsonb(run); end if;
 if (select count(*) from public.asistencias where fecha between run.date_from and run.date_to)>10000 then raise exception 'Range too large'; end if;
 for r in select a.id,a.employee_id,a.fecha,a.hora_entrada,a.hora_salida,l.aurora_person_id
  from public.asistencias a left join public.aurora_employee_links l on l.tenant_id=p_tenant and l.aria_employee_id=a.employee_id
  where a.fecha between run.date_from and run.date_to order by a.fecha,a.id loop
  reason:=null; tid:=null; stamp:=null;
  snap:=pg_catalog.jsonb_build_object('person',r.aurora_person_id,'date',r.fecha,'entry',r.hora_entrada,'exit',r.hora_salida);
  if r.aurora_person_id is null then reason:='employee_not_linked';
  elsif r.hora_entrada is null then reason:='missing_entry';
  else
   select * into imp from public.aurora_attendance_imports where tenant_id=p_tenant and aria_attendance_id=r.id;
   if found then
    select updated_at into stamp from public.aurora_time_entries where id=imp.time_entry_id for update;
    if imp.source_snapshot=snap then n_same:=n_same+1;
    elsif stamp<>imp.last_written_at then reason:='manual_edit_conflict';
    elsif exists(select 1 from public.aurora_time_entries where person_id=r.aurora_person_id and work_date=r.fecha and id<>imp.time_entry_id) then reason:='manual_entry_conflict';
    else
     update public.aurora_time_entries set work_date=r.fecha,start_time=pg_catalog.left(r.hora_entrada::text,5),end_time=coalesce(pg_catalog.left(r.hora_salida::text,5),''),
      correction_reason='Actualización de la asistencia original en ARIA',updated_by='aria_sync'
      where id=imp.time_entry_id returning updated_at into stamp;
     update public.aurora_attendance_imports set source_snapshot=snap,last_written_at=stamp where tenant_id=p_tenant and aria_attendance_id=r.id;
     n_update:=n_update+1;
    end if;
   else
    if exists(select 1 from public.aurora_time_entries where person_id=r.aurora_person_id and work_date=r.fecha) then reason:='manual_entry_conflict';
    else
     insert into public.aurora_time_entries(person_id,work_date,start_time,end_time,notes,created_by,updated_by)
      values(r.aurora_person_id,r.fecha,pg_catalog.left(r.hora_entrada::text,5),coalesce(pg_catalog.left(r.hora_salida::text,5),''),'Asistencia importada de ARIA. Descansos pendientes de revisión.','aria_sync','aria_sync')
      returning id,updated_at into tid,stamp;
     insert into public.aurora_attendance_imports(tenant_id,aria_attendance_id,time_entry_id,source_snapshot,last_written_at) values(p_tenant,r.id,tid,snap,stamp);
     n_insert:=n_insert+1;
    end if;
   end if;
  end if;
  if reason is not null then
   n_pending:=n_pending+1;
   insert into public.aurora_sync_issues(tenant_id,aria_attendance_id,reason) values(p_tenant,r.id,reason)
    on conflict(tenant_id,aria_attendance_id) do update set reason=excluded.reason,last_seen_at=now(),resolved_at=null;
  else
   update public.aurora_sync_issues set resolved_at=now() where tenant_id=p_tenant and aria_attendance_id=r.id and resolved_at is null;
   insert into public.aurora_attendance_events(tenant_id,aria_employee_id,occurred_at,event_type,source)
    values(p_tenant,r.employee_id,(r.fecha+r.hora_entrada) at time zone 'America/Mexico_City','entry','aria') on conflict do nothing;
   if r.hora_salida is not null then
    insert into public.aurora_attendance_events(tenant_id,aria_employee_id,occurred_at,event_type,source)
     values(p_tenant,r.employee_id,((r.fecha+case when r.hora_salida<r.hora_entrada then 1 else 0 end)+r.hora_salida) at time zone 'America/Mexico_City','exit','aria') on conflict do nothing;
   end if;
  end if;
 end loop;
 update public.aurora_sync_runs set status='success',inserted=n_insert,updated=n_update,unchanged=n_same,pending=n_pending,error_code=null,finished_at=now() where id=p_run returning * into run;
 update public.aurora_integration_settings set last_success_at=now(),last_error_code=null,next_retry_at=null where tenant_id=p_tenant;
 return pg_catalog.to_jsonb(run);
end $$;

create function public.aurora_create_reader(p_tenant uuid,p_name text,p_vendor text,p_model text,p_secret text)
returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid; rid uuid;
begin
 if not exists(select 1 from public.aurora_integration_settings where tenant_id=p_tenant) then raise exception 'Unknown workspace'; end if;
 if p_secret !~ '^[a-f0-9]{64}$' then raise exception 'Invalid secret'; end if;
 select vault.create_secret(p_secret,null,'Aurora reader webhook secret') into sid;
 insert into public.aurora_biometric_readers(tenant_id,name,vendor,model,secret_id) values(p_tenant,p_name,p_vendor,p_model,sid) returning id into rid;
 return rid;
end $$;
create function public.aurora_reader_key(p_reader uuid)
returns table(secret text,enabled boolean,test_mode boolean) language sql security definer set search_path='' as $$
 select v.decrypted_secret,r.enabled,r.test_mode from public.aurora_biometric_readers r join vault.decrypted_secrets v on v.id=r.secret_id where r.id=p_reader;
$$;
create function public.aurora_receive_reader(p_reader uuid,p_event_id text,p_hash text,p_event jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare receipt public.aurora_reader_receipts%rowtype;
begin
 perform 1 from public.aurora_biometric_readers where id=p_reader and enabled and test_mode for update;
 if not found then raise exception 'Reader disabled'; end if;
 select * into receipt from public.aurora_reader_receipts where reader_id=p_reader and event_id=p_event_id;
 if found then
  if receipt.body_hash<>p_hash then return 'conflict'; end if;
  return 'duplicate';
 end if;
 insert into public.aurora_reader_receipts(reader_id,event_id,body_hash,event) values(p_reader,p_event_id,p_hash,p_event);
 update public.aurora_biometric_readers set last_received_at=now() where id=p_reader;
 return 'accepted_test';
end $$;

revoke all on function public.aurora_configure_aria(uuid,text,boolean,boolean,text),public.aurora_link_employee(uuid,uuid,uuid),public.aurora_sync_attendance(uuid,uuid),public.aurora_create_reader(uuid,text,text,text,text),public.aurora_reader_key(uuid),public.aurora_receive_reader(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.aurora_configure_aria(uuid,text,boolean,boolean,text),public.aurora_link_employee(uuid,uuid,uuid),public.aurora_sync_attendance(uuid,uuid),public.aurora_create_reader(uuid,text,text,text,text),public.aurora_reader_key(uuid),public.aurora_receive_reader(uuid,text,text,jsonb) to service_role;
comment on table public.aurora_employee_links is 'Explicit ID mapping. Never infer a match from employee names.';
comment on table public.aurora_reader_receipts is 'Canonical signed TEST events. No fingerprint templates or facial images. Native vendor protocols remain unverified.';

create table public.aurora_recovery_contacts (
 tenant_id uuid primary key references public.aurora_integration_settings(tenant_id),
 email text, pending_email text, verified_at timestamptz
);
create table public.aurora_recovery_tokens (
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'),
 tenant_id uuid not null references public.aurora_integration_settings(tenant_id),
 email text not null, purpose text not null check(purpose in ('verify_email','recover')),
 credential_version text not null,
 expires_at timestamptz not null default now()+interval '10 minutes', used_at timestamptz,
 created_at timestamptz not null default now()
);
create index on public.aurora_recovery_tokens(tenant_id,purpose);
alter table public.aurora_recovery_contacts enable row level security;
alter table public.aurora_recovery_tokens enable row level security;
revoke all on public.aurora_recovery_contacts,public.aurora_recovery_tokens from public,anon,authenticated;
grant select,insert,update on public.aurora_recovery_contacts,public.aurora_recovery_tokens to service_role;

create function public.aurora_redeem_recovery(p_hash text,p_version text)
returns text language plpgsql security invoker set search_path='' as $$
declare t public.aurora_recovery_tokens%rowtype; c public.aurora_recovery_contacts%rowtype;
begin
 select * into t from public.aurora_recovery_tokens where token_hash=p_hash;
 if not found or t.used_at is not null or t.expires_at<=now() or t.credential_version<>p_version then return null; end if;
 select * into c from public.aurora_recovery_contacts where tenant_id=t.tenant_id for update;
 if not found then return null; end if;
 select * into t from public.aurora_recovery_tokens where token_hash=p_hash for update;
 if t.used_at is not null or t.expires_at<=now() or t.credential_version<>p_version then return null; end if;
 if t.purpose='verify_email' then
  if c.pending_email is distinct from t.email then return null; end if;
  update public.aurora_recovery_contacts set email=t.email,pending_email=null,verified_at=now() where tenant_id=t.tenant_id;
  -- A replacement recovery address invalidates outstanding login links.
  update public.aurora_recovery_tokens set used_at=now() where tenant_id=t.tenant_id and used_at is null;
 else
  if c.email is distinct from t.email or c.verified_at is null then return null; end if;
  update public.aurora_recovery_tokens set used_at=now() where token_hash=p_hash;
 end if;
 return t.purpose;
end $$;
revoke all on function public.aurora_redeem_recovery(text,text) from public,anon,authenticated;
grant execute on function public.aurora_redeem_recovery(text,text) to service_role;
