create table public.aurora_workspace_settings (
 id uuid primary key default gen_random_uuid(), key text not null unique default 'workspace' check(key='workspace'),
 data jsonb not null default '{}'::jsonb check(jsonb_typeof(data)='object'),
 created_by text not null, updated_by text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.aurora_templates (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 200),
 category text not null check(category in ('contratacion','separacion','personal','seguimiento','personalizado')),
 body text not null check(length(trim(body)) between 1 and 40000), notes text not null default '', source_url text not null default '',
 review_status text not null default 'borrador' check(review_status in ('borrador','revisado')), reviewed_by text not null default '', reviewed_on date,
 active boolean not null default true, base_key text not null default '',
 created_by text not null, updated_by text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(review_status <> 'revisado' or (length(trim(reviewed_by))>0 and reviewed_on is not null))
);
create index on public.aurora_templates(name,id);
do $$ declare t text; begin
 foreach t in array array['aurora_workspace_settings','aurora_templates'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on table public.%I to service_role',t);
  execute format('create trigger aurora_touch before update on public.%I for each row execute function public.aurora_touch()',t);
  execute format('create trigger aurora_audit after insert or update on public.%I for each row execute function public.aurora_record_audit()',t);
 end loop;
end $$;
insert into public.aurora_workspace_settings(created_by,updated_by) values('Sistema','Sistema');
notify pgrst,'reload schema';
