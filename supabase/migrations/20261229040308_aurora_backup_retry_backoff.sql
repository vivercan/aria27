-- Fast healthy batches keep a separate twenty-minute recovery window per item.
-- Only staging/checkpoint metadata changes; source tables and originals are untouched.
begin;
alter table public.aurora_backup_items add column next_attempt_at timestamptz;

-- Older failed attempts have no recorded attempt timestamp. Start a full wait
-- from this migration rather than guessing an earlier eligible time.
update public.aurora_backup_items
set next_attempt_at=clock_timestamp()+interval '20 minutes'
where status<>'verified' and attempts between 1 and 2;

create or replace function public.aurora_backup_batch(p_run uuid)
returns table(id bigint,kind text,item_key text,payload_json text,source_bucket text,source_path text,attempts integer)
language sql stable security invoker set search_path=public,pg_temp as $$
 select i.id,i.kind,i.item_key,i.payload::text,i.source_bucket,i.source_path,i.attempts
 from public.aurora_backup_items i
 where i.run_id=p_run and i.status<>'verified' and i.attempts<3
  and (i.next_attempt_at is null or i.next_attempt_at<=now())
 order by i.id limit 30;
$$;

create or replace function public.aurora_backup_claim_item(p_run uuid,p_worker uuid,p_item bigint)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform 1 from public.aurora_backup_runs
 where id=p_run and status='running' and lease_owner=p_worker and lease_until>clock_timestamp() for update;
 if not found then return false; end if;
 -- Persist both the attempt and its next eligible time before remote I/O.
 -- A killed worker therefore waits just like a recorded copy failure.
 update public.aurora_backup_items
 set attempts=attempts+1,status='error',last_error='copy_interrupted',
     next_attempt_at=clock_timestamp()+interval '20 minutes'
 where id=p_item and run_id=p_run and status<>'verified' and attempts<3
  and (next_attempt_at is null or next_attempt_at<=clock_timestamp());
 return found;
end $$;

-- Checkpoint remains unchanged: the current lease may confirm its in-flight
-- result while next_attempt_at is in the future. Verified items never re-enter.
revoke all on function public.aurora_backup_batch(uuid),public.aurora_backup_claim_item(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.aurora_backup_batch(uuid),public.aurora_backup_claim_item(uuid,uuid,bigint) to service_role;
notify pgrst,'reload schema';
commit;
