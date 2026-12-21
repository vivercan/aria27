-- Preparation only: applying this migration neither rotates the provider key
-- nor changes access to the legacy tables/RPC. Activation is an explicit cutover.
create table public.aurora_faceid_settings (
 tenant_id uuid primary key references public.aurora_integration_settings(tenant_id),
 secret_id uuid references vault.secrets(id),
 enabled boolean not null default false,
 verified_at timestamptz,
 updated_at timestamptz not null default now()
);
create table public.aurora_faceid_operations (
 id uuid primary key,
 tenant_id uuid not null references public.aurora_integration_settings(tenant_id),
 kind text not null check(kind in ('checkin','enroll')),
 employee_id uuid not null references public.employees(id),
 state text not null check(state in ('processing','completed','uncertain')),
 consent_reference text,
 consent_date date,
 provider_image_id uuid,
 response jsonb,
 created_by text not null,
 created_at timestamptz not null default now(),
 completed_at timestamptz,
 check(kind='checkin' or (length(trim(consent_reference)) between 5 and 1000 and consent_date is not null))
);
create index on public.aurora_faceid_operations(tenant_id,created_at desc);
create index on public.aurora_faceid_operations(employee_id);
alter table public.aurora_faceid_settings enable row level security;
alter table public.aurora_faceid_operations enable row level security;
revoke all on public.aurora_faceid_settings, public.aurora_faceid_operations from public,anon,authenticated;
grant select,insert,update on public.aurora_faceid_settings, public.aurora_faceid_operations to service_role;

create function public.aurora_configure_faceid(p_tenant uuid,p_key text)
returns void language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if p_key is null or p_key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  raise exception 'Invalid credential';
 end if;
 insert into public.aurora_faceid_settings(tenant_id) values(p_tenant) on conflict do nothing;
 select secret_id into sid from public.aurora_faceid_settings where tenant_id=p_tenant for update;
 if sid is null then
  sid:=vault.create_secret(p_key,'aurora-faceid-'||p_tenant::text,'CompreFace: server only');
 else
  perform vault.update_secret(sid,p_key);
 end if;
 update public.aurora_faceid_settings set secret_id=sid,verified_at=now(),updated_at=now() where tenant_id=p_tenant;
end $$;
create function public.aurora_faceid_key(p_tenant uuid)
returns text language sql security definer set search_path='' as $$
 select v.decrypted_secret from public.aurora_faceid_settings s join vault.decrypted_secrets v on v.id=s.secret_id where s.tenant_id=p_tenant;
$$;

-- Call only after deploying/testing the authenticated UI and checking the key.
-- Disabling the new gateway NEVER restores anonymous biometric permissions.
create function public.aurora_set_faceid_enabled(p_tenant uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.aurora_faceid_settings where tenant_id=p_tenant and secret_id is not null for update;
 if not found then raise exception 'Configure service first'; end if;
 if p_enabled then
  revoke execute on function public.registrar_checada_facial(uuid,numeric,numeric,numeric) from public,anon,authenticated;
  grant execute on function public.registrar_checada_facial(uuid,numeric,numeric,numeric) to service_role;
  alter table public.face_enrollments enable row level security;
  revoke all on public.face_enrollments from public,anon,authenticated;
  grant select,insert,update on public.face_enrollments to service_role;
 end if;
 update public.aurora_faceid_settings set enabled=p_enabled,updated_at=now() where tenant_id=p_tenant;
end $$;

create function public.aurora_faceid_checkin(p_tenant uuid,p_request uuid,p_employee uuid,p_actor text,
 p_lat numeric default null,p_lng numeric default null,p_accuracy numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior public.aurora_faceid_operations%rowtype; result jsonb;
begin
 if not exists(select 1 from public.aurora_faceid_settings where tenant_id=p_tenant and enabled) then raise exception 'Service disabled'; end if;
 if (p_lat is null) <> (p_lng is null) or p_lat not between -90 and 90 or p_lng not between -180 and 180
    or p_accuracy<0 or p_accuracy>100000 then raise exception 'Invalid coordinates'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('aurora-faceid-request:'||p_request::text,0));
 select * into prior from public.aurora_faceid_operations where id=p_request;
 if found then
  if prior.tenant_id<>p_tenant or prior.kind<>'checkin' or prior.employee_id<>p_employee then raise exception 'Request conflict'; end if;
  return prior.response;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('aurora-faceid-employee:'||p_employee::text,0));
 if not exists(select 1 from public.employees where id=p_employee and status='ACTIVO') then raise exception 'Employee unavailable'; end if;
 result:=public.registrar_checada_facial(p_employee,p_lat,p_lng,p_accuracy);
 insert into public.aurora_faceid_operations(id,tenant_id,kind,employee_id,state,response,created_by,completed_at)
 values(p_request,p_tenant,'checkin',p_employee,'completed',result,p_actor,now());
 return result;
end $$;

-- Reserve before an external write. A timeout must be reconciled, not replayed.
create function public.aurora_reserve_faceid_enrollment(p_tenant uuid,p_request uuid,p_employee uuid,
 p_actor text,p_consent text,p_date date)
returns text language plpgsql security definer set search_path='' as $$
declare prior public.aurora_faceid_operations%rowtype;
begin
 if not exists(select 1 from public.aurora_faceid_settings where tenant_id=p_tenant and enabled) then raise exception 'Service disabled'; end if;
 if not exists(select 1 from public.employees where id=p_employee and status='ACTIVO') then raise exception 'Employee unavailable'; end if;
 if p_consent is null or length(trim(p_consent)) not between 5 and 1000 or p_date is null
    or p_date>(now() at time zone 'America/Mexico_City')::date then raise exception 'Consent reference required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('aurora-faceid-request:'||p_request::text,0));
 select * into prior from public.aurora_faceid_operations where id=p_request;
 if found then
  if prior.tenant_id<>p_tenant or prior.kind<>'enroll' or prior.employee_id<>p_employee
     or prior.consent_reference<>p_consent or prior.consent_date<>p_date then raise exception 'Request conflict'; end if;
  return prior.state;
 end if;
 insert into public.aurora_faceid_operations(id,tenant_id,kind,employee_id,state,consent_reference,consent_date,created_by)
 values(p_request,p_tenant,'enroll',p_employee,'processing',p_consent,p_date,p_actor);
 return 'reserved';
end $$;
create function public.aurora_finish_faceid_enrollment(p_tenant uuid,p_request uuid,p_image uuid)
returns void language plpgsql security definer set search_path='' as $$
declare op public.aurora_faceid_operations%rowtype;
begin
 select * into op from public.aurora_faceid_operations where id=p_request and tenant_id=p_tenant and kind='enroll' for update;
 if not found or p_image is null then raise exception 'Enrollment unavailable'; end if;
 if op.state='completed' then
  if op.provider_image_id<>p_image then raise exception 'Image conflict'; end if;
  return;
 end if;
 insert into public.face_enrollments(employee_id,compreface_subject,compreface_image_ids,active)
 values(op.employee_id,op.employee_id::text,array[p_image::text],true);
 update public.aurora_faceid_operations set state='completed',provider_image_id=p_image,
  response='{"ok":true}'::jsonb,completed_at=now() where id=p_request;
end $$;
revoke all on function public.aurora_configure_faceid(uuid,text), public.aurora_faceid_key(uuid),
 public.aurora_set_faceid_enabled(uuid,boolean), public.aurora_faceid_checkin(uuid,uuid,uuid,text,numeric,numeric,numeric),
 public.aurora_reserve_faceid_enrollment(uuid,uuid,uuid,text,text,date), public.aurora_finish_faceid_enrollment(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.aurora_configure_faceid(uuid,text), public.aurora_faceid_key(uuid),
 public.aurora_set_faceid_enabled(uuid,boolean), public.aurora_faceid_checkin(uuid,uuid,uuid,text,numeric,numeric,numeric),
 public.aurora_reserve_faceid_enrollment(uuid,uuid,uuid,text,text,date), public.aurora_finish_faceid_enrollment(uuid,uuid,uuid)
 to service_role;
