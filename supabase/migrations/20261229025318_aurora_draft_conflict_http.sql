-- A stale editor revision is a domain conflict, not a retryable serialization failure.
-- PT409 makes PostgREST return promptly instead of retrying the transaction.
create or replace function public.aurora_save_draft(p_workspace uuid,p_principal text,p_key text,p_resource text,
 p_record uuid,p_version timestamptz,p_request uuid,p_values jsonb,p_revision integer) returns public.aurora_drafts
 language plpgsql security invoker set search_path='' as $$
declare result public.aurora_drafts;
begin
 if p_revision=0 then
  insert into public.aurora_drafts(workspace_id,principal_key,draft_key,resource,record_id,record_version,request_id,payload)
  values(p_workspace,p_principal,p_key,p_resource,p_record,p_version,p_request,p_values)
  on conflict(workspace_id,principal_key,draft_key) do nothing returning * into result;
 else
  update public.aurora_drafts set payload=p_values,record_version=p_version,request_id=p_request,revision=revision+1,
   saved_at=clock_timestamp(),cleared_at=null
  where workspace_id=p_workspace and principal_key=p_principal and draft_key=p_key and revision=p_revision
   and resource=p_resource and record_id is not distinct from p_record returning * into result;
 end if;
 if result.id is null then raise exception 'Draft changed in another window' using errcode='PT409'; end if;
 return result;
end $$;
revoke all on function public.aurora_save_draft(uuid,text,text,text,uuid,timestamptz,uuid,jsonb,integer) from public,anon,authenticated;
grant execute on function public.aurora_save_draft(uuid,text,text,text,uuid,timestamptz,uuid,jsonb,integer) to service_role;
