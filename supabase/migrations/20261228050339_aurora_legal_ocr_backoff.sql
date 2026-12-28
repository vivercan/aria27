-- Archiving an original awaiting OCR is not a failed official source.
begin;
create or replace function public.aurora_legal_refresh_record(p_run_id uuid,p_owner uuid,p_source_id uuid,p_outcome text,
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
 failures:=case when p_error_code='original_archived_ocr_pending' and original_path is not null then 0
   when p_outcome in ('retry','blocked') then source.consecutive_failures+1 else 0 end;
 update legal_refresh_sources set status=p_outcome,last_checked_at=now(),consecutive_failures=failures,
  last_success_at=case when p_outcome in ('imported','unchanged','index_checked') then now() else last_success_at end,
  last_archived_at=case when p_outcome='imported' then now() when p_outcome='unchanged' then coalesce(last_archived_at,(select fetched_at from legal_documents where id=p_document_id)) else last_archived_at end,
  last_original_archived_at=case when original_path is not null and last_original_hash is distinct from p_hash then now() else last_original_archived_at end,
  last_original_storage_path=coalesce(original_path,last_original_storage_path),
  last_original_hash=case when original_path is not null then p_hash else last_original_hash end,
  last_hash=case when p_outcome in ('imported','unchanged','index_checked') then p_hash else last_hash end,
  last_document_id=coalesce(p_document_id,last_document_id),error_code=left(p_error_code,120),
  next_attempt_at=case when p_outcome='blocked' then null when p_error_code='original_archived_ocr_pending' then now()+interval '24 hours'
   when p_outcome='retry' then now()+make_interval(mins=>least(1440,15*(2^least(failures,7))::integer)) else now()+interval '24 hours' end
 where id=p_source_id;
 return true;
end $$;

notify pgrst,'reload schema';
commit;
