-- Aurora logical backups: private, additive, resumable; never prunes originals.
create table public.aurora_backup_runs (
  id uuid primary key default gen_random_uuid(),
  backup_day date not null unique default (now() at time zone 'UTC')::date,
  status text not null default 'running' check (status in ('running','complete','partial')),
  started_at timestamptz not null default now(), completed_at timestamptz,
  lease_owner uuid, lease_until timestamptz,
  item_count integer not null default 0, verified_count integer not null default 0,
  table_count integer not null default 0, file_count integer not null default 0, coverage_errors integer not null default 0,
  manifest_path text, manifest_sha256 text, commit_sha text,
  restore_verified_at timestamptz, restore_evidence jsonb,
  last_error text
);
create table public.aurora_backup_items (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.aurora_backup_runs(id),
  kind text not null check (kind in ('table','file','schema')),
  item_key text not null, payload jsonb,
  source_bucket text, source_path text, source_version text,
  backup_path text, sha256 text, size_bytes bigint,
  status text not null default 'pending' check (status in ('pending','verified','error')),
  attempts integer not null default 0, last_error text, verified_at timestamptz,
  unique(run_id,item_key)
);
create index aurora_backup_items_pending on public.aurora_backup_items(run_id,status,id);
create table public.aurora_health_checks (
  check_key text primary key, status text not null check (status in ('ok','attention','pending','error')),
  checked_at timestamptz not null default now(), details jsonb not null default '{}'::jsonb
);
alter table public.aurora_backup_runs enable row level security;
alter table public.aurora_backup_items enable row level security;
alter table public.aurora_health_checks enable row level security;
revoke all on public.aurora_backup_runs,public.aurora_backup_items,public.aurora_health_checks from public,anon,authenticated;
grant all on public.aurora_backup_runs,public.aurora_backup_items,public.aurora_health_checks to service_role;
grant usage,select on sequence public.aurora_backup_items_id_seq to service_role;

-- Snapshot all Aurora tables and shared legal tables in ONE INSERT statement.
-- The file inventory is read in that same MVCC snapshot. Copying bytes happens later;
-- version checks before/after each copy reject storage objects modified since this cut.
create or replace function public.aurora_backup_begin(p_worker uuid,p_commit text default null)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare r public.aurora_backup_runs; t record; clauses text[] := '{}'; schema_rows jsonb := '[]'; cols jsonb; definitions jsonb; n integer := 0;
begin
  perform pg_advisory_xact_lock(726202627);
  -- Complete an interrupted cut before opening the next daily cut.
  select * into r from public.aurora_backup_runs where status='running' order by started_at limit 1 for update;
  if not found then
    select * into r from public.aurora_backup_runs where backup_day=(now() at time zone 'UTC')::date for update;
  end if;
  if r.id is not null then
    if r.status<>'running' then return jsonb_build_object('id',r.id,'status',r.status,'claimed',false); end if;
    if r.lease_until>now() and r.lease_owner<>p_worker then return jsonb_build_object('id',r.id,'status','busy','claimed',false); end if;
    update public.aurora_backup_runs set lease_owner=p_worker,lease_until=now()+interval '90 seconds' where id=r.id;
    return jsonb_build_object('id',r.id,'status','running','claimed',true);
  end if;
  insert into public.aurora_backup_runs(lease_owner,lease_until,commit_sha)
    values(p_worker,now()+interval '90 seconds',left(p_commit,64)) returning * into r;
  for t in select c.oid,c.relname from pg_class c join pg_namespace ns on ns.oid=c.relnamespace
    where ns.nspname='public' and c.relkind='r'
      and (c.relname like 'aurora\_%' escape '\' or c.relname like 'legal\_%' escape '\' or c.relname in ('template_catalog','nom_catalog','authorities','salary_tables','overtime_rules','termination_rules','fetch_log'))
      and c.relname not in ('aurora_backup_runs','aurora_backup_items','aurora_health_checks') order by c.relname
  loop
    n:=n+1;
    select jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull,'generated',a.attgenerated,'identity',a.attidentity,'default',pg_get_expr(d.adbin,d.adrelid)) order by a.attnum)
      into cols from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
      where a.attrelid=t.oid and a.attnum>0 and not a.attisdropped;
    select coalesce(jsonb_agg(jsonb_build_object('name',c.conname,'definition',pg_get_constraintdef(c.oid),'type',c.contype,
      'columns',(select jsonb_agg(a.attname order by k.ord) from unnest(c.conkey) with ordinality k(num,ord) join pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.num),
      'reference_table',case when c.confrelid<>0 then c.confrelid::regclass::text end,
      'reference_columns',(select jsonb_agg(a.attname order by k.ord) from unnest(c.confkey) with ordinality k(num,ord) join pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.num))),'[]')
      into definitions from pg_constraint c where c.conrelid=t.oid;
    schema_rows:=schema_rows||jsonb_build_array(jsonb_build_object('table',t.relname,'columns',cols,'constraints',definitions));
    clauses:=array_append(clauses,format(
      'select %L::uuid,''table'',%L||'':''||coalesce(chunk,0)::text,jsonb_build_object(''table'',%L,''rows'',coalesce(rows,''[]''::jsonb)),null::text,null::text,null::text from (select ((rn-1)/100) as chunk,jsonb_agg(data order by rn) as rows from (select row_number() over(order by ctid) rn,to_jsonb(x) data from public.%I x) q group by ((rn-1)/100)) chunks right join (select 1) one on true',
      r.id,t.relname,t.relname,t.relname));
  end loop;
  clauses:=array_append(clauses,format('select %L::uuid,''schema'',''schema'',%L::jsonb||jsonb_build_object(''required_files'',coalesce((select jsonb_agg(ref) from (select jsonb_build_object(''bucket'',''legal-raw'',''path'',storage_path,''sha256'',content_hash) ref from public.legal_documents union all select jsonb_build_object(''bucket'',''aurora-rh'',''path'',storage_path,''sha256'',content_sha256) from public.aurora_documents where storage_path is not null) refs),''[]''::jsonb)),null::text,null::text,null::text',r.id,jsonb_build_object('format','aurora-logical-schema-v1','tables',schema_rows)::text));
  clauses:=array_append(clauses,format('select %L::uuid,''file'',bucket_id||''/''||name,jsonb_build_object(''id'',id,''metadata'',metadata,''updated_at'',updated_at,''expected_sha256'',case when bucket_id=''legal-raw'' then (select content_hash from public.legal_documents d where d.storage_path=o.name limit 1) else (select content_sha256 from public.aurora_documents d where d.storage_path=o.name limit 1) end),bucket_id,name,version from storage.objects o where bucket_id in (''aurora-rh'',''legal-raw'') and coalesce(is_delete_marker,false)=false and archived_at is null',r.id));
  execute 'insert into public.aurora_backup_items(run_id,kind,item_key,payload,source_bucket,source_path,source_version) '||array_to_string(clauses,' union all ');
  update public.aurora_backup_runs set table_count=n,
    item_count=(select count(*) from public.aurora_backup_items where run_id=r.id),
    file_count=(select count(*) from public.aurora_backup_items where run_id=r.id and kind='file'),
    coverage_errors=(select count(*) from public.aurora_backup_items s cross join lateral jsonb_array_elements(s.payload->'required_files') ref where s.run_id=r.id and s.kind='schema' and not exists(select 1 from public.aurora_backup_items f where f.run_id=r.id and f.kind='file' and f.source_bucket=ref->>'bucket' and f.source_path=ref->>'path')) where id=r.id;
  return jsonb_build_object('id',r.id,'status','running','claimed',true);
end $$;

create or replace function public.aurora_backup_source_matches(p_item bigint)
returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
 select exists(select 1 from public.aurora_backup_items i join storage.objects o
   on o.bucket_id=i.source_bucket and o.name=i.source_path
   where i.id=p_item and o.version is not distinct from i.source_version
     and o.id::text=i.payload->>'id' and to_jsonb(o.updated_at)=i.payload->'updated_at'
     and coalesce(o.is_delete_marker,false)=false);
$$;
revoke all on function public.aurora_backup_begin(uuid,text),public.aurora_backup_source_matches(bigint) from public,anon,authenticated;
grant execute on function public.aurora_backup_begin(uuid,text),public.aurora_backup_source_matches(bigint) to service_role;

-- JSONB is serialized by Postgres before crossing JavaScript, preserving bigint/numeric precision.
create or replace function public.aurora_backup_batch(p_run uuid)
returns table(id bigint,kind text,item_key text,payload_json text,source_bucket text,source_path text,attempts integer)
language sql stable security invoker set search_path=public,pg_temp as $$
 select i.id,i.kind,i.item_key,i.payload::text,i.source_bucket,i.source_path,i.attempts
 from public.aurora_backup_items i where i.run_id=p_run and i.status<>'verified' and i.attempts<3 order by i.id limit 30;
$$;
revoke all on function public.aurora_backup_batch(uuid) from public,anon,authenticated;
grant execute on function public.aurora_backup_batch(uuid) to service_role;
