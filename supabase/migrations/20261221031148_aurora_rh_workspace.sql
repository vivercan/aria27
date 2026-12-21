-- AURORA RH: espacio separado dentro de ARIA27. No modifica tablas existentes.
-- El acceso se realiza exclusivamente por API con sesión ARIA y rol admin/rh/direccion.
create table public.aurora_vacancies (
 id uuid primary key default gen_random_uuid(), title text not null, department text not null default '', location text not null default '', description text not null default '', requirements text not null default '',
 status text not null default 'abierta' check(status in ('abierta','pausada','cubierta','cerrada')),
 created_by text not null, updated_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.aurora_candidates (
 id uuid primary key default gen_random_uuid(), full_name text not null, email text not null default '', phone text not null default '', location text not null default '', desired_role text not null default '', skills text not null default '', experience text not null default '', source text not null default '',
 vacancy_id uuid references public.aurora_vacancies(id) on delete restrict,
 stage text not null default 'nuevo' check(stage in ('nuevo','contactado','entrevista','evaluacion','oferta','contratado','archivado')), notes text not null default '',
 search_text tsvector generated always as (to_tsvector('spanish',full_name || ' ' || desired_role || ' ' || skills || ' ' || experience || ' ' || location)) stored,
 created_by text not null, updated_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.aurora_evaluations (
 id uuid primary key default gen_random_uuid(), candidate_id uuid not null references public.aurora_candidates(id) on delete restrict,
 type text not null check(type in ('socioeconomico','psicometrico','referencias_laborales','buro_laboral')),
 status text not null default 'pendiente' check(status in ('pendiente','en_proceso','completado','cancelado')),
 instrument text not null default '', provider text not null default '', responsible text not null,
 scheduled_on date, completed_on date, consent_reference text not null check(length(trim(consent_reference))>0), consent_date date not null,
 findings text not null default '', source_reference text not null default '',
 created_by text not null, updated_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(completed_on is null or completed_on>=consent_date),
 check(status<>'completado' or (completed_on is not null and length(trim(findings))>0 and length(trim(source_reference))>0 and (type<>'psicometrico' or length(trim(instrument))>0)))
);
create table public.aurora_people (
 id uuid primary key default gen_random_uuid(), full_name text not null, email text not null default '', phone text not null default '', position text not null, department text not null default '', company text not null default '', start_date date,
 status text not null default 'activo' check(status in ('activo','baja')), notes text not null default '',
 created_by text not null, updated_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.aurora_cases (
 id uuid primary key default gen_random_uuid(), title text not null, person_id uuid references public.aurora_people(id) on delete restrict,
 category text not null default 'consulta' check(category in ('consulta','incidencia','documentacion','seguimiento')),
 status text not null default 'abierto' check(status in ('abierto','en_revision','resuelto','archivado')),
 responsible text not null default '', due_date date, facts text not null, resolution text not null default '',
 created_by text not null, updated_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.aurora_time_entries (
 id uuid primary key default gen_random_uuid(), person_id uuid not null references public.aurora_people(id) on delete restrict, work_date date not null,
 start_time text not null check(start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'), end_time text not null default '' check(end_time='' or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
 break_minutes integer not null default 0 check(break_minutes between 0 and 720),
 status text not null default 'registrado' check(status in ('registrado','por_aclarar','aclarado')), notes text not null default '', correction_reason text not null default '',
 created_by text not null, updated_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(person_id,work_date,start_time)
);
create table public.aurora_documents (
 id uuid primary key default gen_random_uuid(), candidate_id uuid references public.aurora_candidates(id) on delete restrict, person_id uuid references public.aurora_people(id) on delete restrict, evaluation_id uuid references public.aurora_evaluations(id) on delete restrict,
 name text not null, storage_path text not null unique, mime_type text not null, size_bytes integer not null check(size_bytes>0 and size_bytes<=4194304),
 category text not null default 'documento', created_by text not null, updated_by text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(num_nonnulls(candidate_id,person_id,evaluation_id)<=1)
);
create table public.aurora_audit (
 id bigint generated always as identity primary key, table_name text not null, record_id uuid not null, action text not null, actor text not null,
 previous_time_entry jsonb, created_at timestamptz not null default now()
);
create table public.aurora_chat (
 id uuid primary key default gen_random_uuid(), user_email text not null, question text not null, answer text not null, sources jsonb not null default '[]', created_at timestamptz not null default now()
);

create index on public.aurora_candidates(vacancy_id);
create index on public.aurora_candidates using gin(search_text);
create index on public.aurora_candidates(stage,created_at desc);
create index on public.aurora_evaluations(candidate_id);
create index on public.aurora_cases(person_id);
create index on public.aurora_time_entries(person_id,work_date desc);
create index on public.aurora_documents(candidate_id);
create index on public.aurora_documents(person_id);
create index on public.aurora_documents(evaluation_id);
create index on public.aurora_audit(record_id,created_at desc);
create index on public.aurora_chat(user_email,created_at desc);

create function public.aurora_touch() returns trigger language plpgsql set search_path=public as $$
begin
 if tg_table_name='aurora_time_entries' then
  if length(trim(new.correction_reason))=0 then raise exception 'A correction reason is required'; end if;
 end if;
 new.updated_at=clock_timestamp();
 return new;
end $$;
create function public.aurora_record_audit() returns trigger language plpgsql set search_path=public as $$
begin
 insert into public.aurora_audit(table_name,record_id,action,actor,previous_time_entry)
 values(tg_table_name,new.id,tg_op,new.updated_by,case when tg_table_name='aurora_time_entries' and tg_op='UPDATE' then to_jsonb(old) else null end);
 return new;
end $$;
revoke all on function public.aurora_touch() from public,anon,authenticated;
revoke all on function public.aurora_record_audit() from public,anon,authenticated;
grant execute on function public.aurora_touch(),public.aurora_record_audit() to service_role;

do $$ declare t text; begin
 foreach t in array array['aurora_vacancies','aurora_candidates','aurora_evaluations','aurora_people','aurora_cases','aurora_time_entries','aurora_documents','aurora_audit','aurora_chat'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on table public.%I to service_role',t);
  if t not in ('aurora_audit','aurora_chat') then
   execute format('create trigger aurora_touch before update on public.%I for each row execute function public.aurora_touch()',t);
   execute format('create trigger aurora_audit after insert or update on public.%I for each row execute function public.aurora_record_audit()',t);
  end if;
 end loop;
end $$;
revoke all on sequence public.aurora_audit_id_seq from public,anon,authenticated;
grant usage,select on sequence public.aurora_audit_id_seq to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('aurora-rh','aurora-rh',false,4194304,array['application/pdf','image/jpeg','image/png','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
comment on table public.aurora_candidates is 'AURORA RH: registros propios, sin fusionar Personal/ARIA27; acceso API autorizado.';
notify pgrst,'reload schema';
