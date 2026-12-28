-- Count an attempt before remote I/O; refuse checkpoints from expired workers.
create function public.aurora_backup_claim_item(p_run uuid,p_worker uuid,p_item bigint)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform 1 from public.aurora_backup_runs where id=p_run and status='running' and lease_owner=p_worker and lease_until>clock_timestamp() for update;
 if not found then return false; end if;
 update public.aurora_backup_items set attempts=attempts+1,status='error',last_error='copy_interrupted'
 where id=p_item and run_id=p_run and status<>'verified' and attempts<3;
 return found;
end $$;
create function public.aurora_backup_checkpoint_item(p_run uuid,p_worker uuid,p_item bigint,p_result jsonb)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform 1 from public.aurora_backup_runs where id=p_run and status='running' and lease_owner=p_worker and lease_until>clock_timestamp() for update;
 if not found then return false; end if;
 if p_result->>'status' not in ('verified','error') then raise exception 'invalid checkpoint'; end if;
 if p_result->>'status'='verified' and (p_result->>'sha256' !~ '^[a-f0-9]{64}$' or p_result->>'backup_path' not like 'aurora-v1/'||p_run::text||'/items/'||p_item::text||'-'||p_worker::text||'.%') then raise exception 'invalid copy reference'; end if;
 update public.aurora_backup_items set status=p_result->>'status',last_error=left(p_result->>'last_error',200),
 backup_path=coalesce(p_result->>'backup_path',backup_path),sha256=coalesce(p_result->>'sha256',sha256),
 size_bytes=coalesce((p_result->>'size_bytes')::bigint,size_bytes),verified_at=coalesce((p_result->>'verified_at')::timestamptz,verified_at)
 where id=p_item and run_id=p_run and status<>'verified';
 return found;
end $$;
revoke all on function public.aurora_backup_claim_item(uuid,uuid,bigint),public.aurora_backup_checkpoint_item(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.aurora_backup_claim_item(uuid,uuid,bigint),public.aurora_backup_checkpoint_item(uuid,uuid,bigint,jsonb) to service_role;
notify pgrst,'reload schema';

-- Every reference must agree with the verified original, including shared paths.
create function public.aurora_backup_integrity_errors(p_run uuid)
returns integer language sql stable security invoker set search_path=public,pg_temp as $$
 select count(*)::integer from public.aurora_backup_items s cross join lateral jsonb_array_elements(s.payload->'required_files') ref
 where s.run_id=p_run and s.kind='schema' and not exists(
  select 1 from public.aurora_backup_items f where f.run_id=p_run and f.kind='file' and f.status='verified'
  and f.source_bucket=ref->>'bucket' and f.source_path=ref->>'path'
  and (nullif(ref->>'sha256','') is null or f.sha256=ref->>'sha256'));
$$;
revoke all on function public.aurora_backup_integrity_errors(uuid) from public,anon,authenticated;
grant execute on function public.aurora_backup_integrity_errors(uuid) to service_role;
notify pgrst,'reload schema';
