-- OCR of already archived official originals. No tenant/auth tables or storage mutations.
begin;
create table public.legal_ocr_requests (
 run_key text not null,
 request_id uuid not null,
 token_jti text not null unique,
 body_hash text not null check(body_hash ~ '^[a-f0-9]{64}$'),
 command text not null check(command in ('begin','next','complete','fail','finish')),
 result jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 primary key(run_key,request_id)
);
create table public.legal_ocr_attempts (
 source_id uuid not null references public.legal_refresh_sources(id),
 content_hash text not null check(content_hash ~ '^[a-f0-9]{64}$'),
 attempts integer not null check(attempts between 1 and 3),
 next_attempt_at timestamptz not null,
 error_code text not null,
 primary key(source_id,content_hash)
);
alter table public.legal_ocr_requests enable row level security;
alter table public.legal_ocr_attempts enable row level security;
revoke all on public.legal_ocr_requests,public.legal_ocr_attempts from public,anon,authenticated;
grant select,insert,update on public.legal_ocr_requests,public.legal_ocr_attempts to service_role;

create function public.aurora_legal_ocr_command(
 p_run_key text,p_owner uuid,p_request_id uuid,p_jti text,p_body_hash text,
 p_command text,p_trigger text,p_data jsonb default '{}'
) returns jsonb language plpgsql security invoker set search_path=public,pg_catalog as $$
declare
 replay legal_ocr_requests%rowtype; source legal_refresh_sources%rowtype;
 run legal_refresh_runs%rowtype; document legal_documents%rowtype; event legal_refresh_events%rowtype;
 outcome_result jsonb; summary jsonb; details jsonb; source_record_id uuid; count_attempts integer;
 inserted boolean:=false; outcome text; error_code text;
 note constant text:='Versión extraída automáticamente de un original oficial archivado. Un cambio de bytes no acredita una reforma ni vigencia. Pendiente de revisión humana; versiones anteriores conservadas.';
begin
 if p_run_key is null or p_run_key !~ '^github-ocr-[1-9][0-9]{0,19}-[1-9][0-9]{0,5}$' or p_owner is null or p_request_id is null or
    p_jti is null or p_jti !~ '^[A-Za-z0-9_-]{1,200}$' or p_body_hash is null or p_body_hash !~ '^[a-f0-9]{64}$' or
    p_command is null or p_command not in ('begin','next','complete','fail','finish') or p_trigger is null or
    p_trigger not in ('manual','schedule') or jsonb_typeof(p_data) is distinct from 'object' then
  raise exception 'Invalid OCR command';
 end if;
 -- The existing global lease serializes commands and digital/advanced workers.
 perform 1 from legal_refresh_control where singleton for update;
 select * into replay from legal_ocr_requests where run_key=p_run_key and request_id=p_request_id;
 if found then
  if replay.token_jti is distinct from p_jti or replay.body_hash is distinct from p_body_hash or replay.command is distinct from p_command then
   raise exception 'OCR replay differs';
  end if;
  return replay.result;
 end if;
 if exists(select 1 from legal_ocr_requests where token_jti=p_jti) then raise exception 'OCR token already consumed'; end if;
 if (select count(*) from legal_ocr_requests where run_key=p_run_key)>=150 then raise exception 'OCR command limit'; end if;
 insert into legal_ocr_requests(run_key,request_id,token_jti,body_hash,command) values(p_run_key,p_request_id,p_jti,p_body_hash,p_command);

 if p_command='begin' then
  outcome_result:=aurora_legal_refresh_begin(p_run_key,p_owner,p_trigger);
 else
  select * into run from legal_refresh_runs where run_key=p_run_key;
  if not found or not aurora_legal_refresh_heartbeat(run.id,p_owner) then raise exception 'OCR lease lost'; end if;
  if p_command='next' then
   select s.* into source from legal_refresh_sources s
   left join legal_ocr_attempts a on a.source_id=s.id and a.content_hash=s.last_original_hash
   where s.enabled and s.kind='document' and s.status<>'blocked' and s.error_code='original_archived_ocr_pending'
    and coalesce(s.config->>'pdf','true')='true'
    and s.last_original_hash ~ '^[a-f0-9]{64}$'
    and s.last_original_storage_path='legal-raw/originals/'||left(s.last_original_hash,2)||'/'||s.last_original_hash||'.pdf'
    and s.last_original_archived_at is not null
    and jsonb_typeof(s.config->'required_text')='array' and jsonb_array_length(s.config->'required_text')>0
    and (a.source_id is null or (a.attempts<3 and a.next_attempt_at<=now()))
    and not exists(select 1 from legal_refresh_events e where e.run_id=run.id and e.source_id=s.id)
   order by s.last_original_archived_at,s.id limit 1;
   outcome_result:=jsonb_build_object('run_id',run.id,'source',case when found then to_jsonb(source) else null end);
  elsif p_command='finish' then
   if p_data ? 'failed' and jsonb_typeof(p_data->'failed') is distinct from 'boolean' then raise exception 'Invalid OCR finish'; end if;
   select jsonb_build_object('worker_failed',coalesce((p_data->>'failed')::boolean,false),'imported',count(*) filter(where e.outcome='imported'),
     'unchanged',count(*) filter(where e.outcome='unchanged'),'retry',count(*) filter(where e.outcome='retry'),
     'blocked',count(*) filter(where e.outcome='blocked'),'processed',count(*),
     'runtime','github-oidc-ocr','advanced_ocr_scheduled',false) into summary
     from legal_refresh_events e where e.run_id=run.id;
   if not aurora_legal_refresh_finish(run.id,p_owner,
     case when summary->>'worker_failed'='true' and (summary->>'processed')::integer=0 then 'failed'
       when summary->>'worker_failed'='true' or (summary->>'retry')::integer+(summary->>'blocked')::integer>0 then 'partial' else 'success' end,
     summary,case when summary->>'worker_failed'='true' then 'ocr_worker_interrupted' else null end) then
    raise exception 'OCR lease lost';
   end if;
   outcome_result:=jsonb_build_object('finished',true,'run_id',run.id,'summary',summary);
  else
   select * into source from legal_refresh_sources where id=(p_data->>'source_id')::uuid for update;
   if not found or not exists(select 1 from legal_ocr_requests q where q.run_key=p_run_key and q.command='next'
      and q.result->'source'->>'id'=source.id::text and q.result->'source'->>'last_original_hash'=p_data->>'content_hash') then
    raise exception 'OCR source not assigned';
   end if;
   select * into event from legal_refresh_events where run_id=run.id and source_id=source.id;
   if found then
    if event.content_hash is distinct from p_data->>'content_hash' then raise exception 'OCR checkpoint differs'; end if;
    outcome_result:=jsonb_build_object('outcome',event.outcome,'document_id',event.document_id,'already_recorded',true);
   else
    if not source.enabled or source.kind<>'document' or source.status='blocked' or
      source.error_code is distinct from 'original_archived_ocr_pending' or
      source.last_original_hash is distinct from p_data->>'content_hash' or source.last_original_archived_at is null or
      source.last_original_storage_path is distinct from 'legal-raw/originals/'||left(source.last_original_hash,2)||'/'||source.last_original_hash||'.pdf' then
     raise exception 'OCR source no longer eligible';
    end if;
    if p_command='fail' then
     if p_data->>'error_code' is null or p_data->>'error_code' not in ('extraction_timeout','extraction_failed','original_integrity_failed','result_too_large','identity_mismatch') then
      raise exception 'Invalid OCR error';
     end if;
     insert into legal_ocr_attempts(source_id,content_hash,attempts,next_attempt_at,error_code)
      values(source.id,source.last_original_hash,1,now()+interval '30 minutes',p_data->>'error_code')
      on conflict(source_id,content_hash) do update set attempts=least(3,legal_ocr_attempts.attempts+1),
       next_attempt_at=now()+interval '1 hour',error_code=excluded.error_code returning attempts into count_attempts;
     outcome:=case when count_attempts>=3 or p_data->>'error_code' in ('original_integrity_failed','identity_mismatch') then 'blocked' else 'retry' end;
     error_code:=case when outcome='blocked' then 'ocr_review_required' else 'original_archived_ocr_pending' end;
     details:=jsonb_build_object('original_verified',p_data->>'error_code'<>'original_integrity_failed','storage_path',source.last_original_storage_path,
      'ocr_error_code',p_data->>'error_code','ocr_attempts',count_attempts,'raw_error_recorded',false,'extraction_status','pending');
    else
     if p_data->>'full_text' is null or octet_length(p_data->>'full_text') not between 1 and 3750000 or
       jsonb_typeof(p_data->'pages') is distinct from 'array' or jsonb_typeof(p_data->'quality') is distinct from 'object' then
      raise exception 'Invalid OCR extraction';
     end if;
     -- Same hash through an official mirror is the same original. Never update
     -- an existing or reviewed document, its articles, metadata or diagnostics.
     select * into document from legal_documents where content_hash=source.last_original_hash
       order by (source_url=source.source_url) desc,id limit 1;
     if not found then
      insert into legal_sources(id,source_url,fetched_at,content_hash,source_content_hash,jurisdiction,review_status,notes,name,type,url,status)
       values((p_data->>'source_record_id')::uuid,source.source_url,source.last_original_archived_at,source.last_original_hash,source.last_original_hash,
        source.jurisdiction,'no_revisado',note,source.title,coalesce(source.config->>'type','documento_oficial'),source.source_url,'descargado')
       on conflict(source_url,content_hash) do nothing;
      select id into source_record_id from legal_sources where source_url=source.source_url and content_hash=source.last_original_hash;
      insert into legal_documents(id,source_url,fetched_at,content_hash,source_content_hash,jurisdiction,review_status,notes,source_id,title,version,
        storage_path,full_text,ocr,media_type)
       values((p_data->>'document_id')::uuid,source.source_url,source.last_original_archived_at,source.last_original_hash,source.last_original_hash,
        source.jurisdiction,'no_revisado',note,source_record_id,source.title,left(source.last_original_hash,12),
        source.last_original_storage_path,p_data->>'full_text',(p_data->>'ocr')::boolean,'application/pdf')
       on conflict(source_url,content_hash) do nothing returning * into document;
      inserted:=found;
      if not inserted then select * into document from legal_documents where source_url=source.source_url and content_hash=source.last_original_hash; end if;
      if inserted then
       perform aurora_legal_write_quality(document.id,source.last_original_hash,p_data->'quality',p_data->'pages');
      end if;
     end if;
     outcome:=case when inserted then 'imported' else 'unchanged' end;
     details:=jsonb_build_object('original_verified',true,'storage_path',document.storage_path,'readback',true,
      'quality_analyzed',inserted,'ocr',document.ocr,'review_status',document.review_status,'human_review_preserved',true,
      'resumed_archived_original',true,'legal_change_verified',false,'article_index_pending',inserted);
     if document.source_url<>source.source_url then details:=details||jsonb_build_object('alias_of',document.source_url); end if;
    end if;
    if not aurora_legal_refresh_record(run.id,p_owner,source.id,outcome,document.id,source.last_original_hash,details,error_code) then
     raise exception 'OCR lease lost';
    end if;
    outcome_result:=jsonb_build_object('outcome',outcome,'document_id',document.id,'review_status',document.review_status);
   end if;
  end if;
 end if;
 update legal_ocr_requests set result=outcome_result where run_key=p_run_key and request_id=p_request_id;
 return outcome_result;
end $$;
revoke all on function public.aurora_legal_ocr_command(text,uuid,uuid,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.aurora_legal_ocr_command(text,uuid,uuid,text,text,text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
