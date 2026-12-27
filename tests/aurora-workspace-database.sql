begin;
set local role service_role;
do $test$
declare wa uuid; wb uuid; a uuid; b uuid; c uuid; lead uuid; converted uuid; exported jsonb; valid boolean;
begin
 wa:=public.aurora_create_workspace('QA temporal A','qa-synthetic');
 wb:=public.aurora_create_workspace('QA temporal B','qa-synthetic');
 insert into public.aurora_accounts(workspace_id,username,name,role) values(wa,'qa_'||replace(wa::text,'-',''),'Synthetic Admin','admin') returning id into a;
 insert into public.aurora_accounts(workspace_id,username,name,role) values(wb,'qa_'||replace(wb::text,'-',''),'Synthetic Viewer','viewer') returning id into b;
 perform public.aurora_issue_account_invite(a,repeat('a',64),now()+interval '1 hour','qa-synthetic');
 perform public.aurora_issue_account_invite(a,repeat('b',64),now()+interval '1 hour','qa-synthetic');
 if public.aurora_redeem_account_invite(repeat('a',64),'scrypt$131072$8$1$'||repeat('a',32)||'$'||repeat('b',128)) is not null then raise exception 'Old invite reused'; end if;
 if public.aurora_redeem_account_invite(repeat('b',64),'scrypt$131072$8$1$'||repeat('a',32)||'$'||repeat('b',128))<>a then raise exception 'Activation failed'; end if;
 if public.aurora_redeem_account_invite(repeat('b',64),'scrypt$131072$8$1$'||repeat('a',32)||'$'||repeat('b',128)) is not null then raise exception 'Invite replay'; end if;
 valid:=false;
 begin
  perform public.aurora_change_account(wa,a,'viewer',true,'qa-synthetic');
 exception when others then
  if sqlerrm='Keep an active administrator' then valid:=true; else raise; end if;
 end;
 if not valid then raise exception 'Last administrator could be removed'; end if;
 insert into public.aurora_candidates(workspace_id,full_name,created_by,updated_by) values(wb,'Other company test','qa-synthetic','qa-synthetic') returning id into c;
 valid:=false;
 begin
  insert into public.aurora_evaluations(workspace_id,candidate_id,type,responsible,consent_reference,consent_date,created_by,updated_by)
  values(wa,c,'referencias_laborales','Synthetic','Synthetic',current_date,'qa-synthetic','qa-synthetic');
 exception when foreign_key_violation then valid:=true;
 end;
 if not valid then raise exception 'Cross-company evaluation accepted'; end if;
 valid:=false;
 begin
  insert into public.aurora_sessions(token_hash,credential_version,workspace_id,account_id,expires_at)
  values(repeat('c',64),repeat('d',64),wa,b,now()+interval '1 hour');
 exception when foreign_key_violation then valid:=true;
 end;
 if not valid then raise exception 'Cross-company session accepted'; end if;
 insert into public.aurora_sourcing_leads(workspace_id,full_name,professional_title,source_url,created_by,updated_by)
 values(wa,'Synthetic Lead','Analyst','https://example.invalid/qa-profile','qa-synthetic','qa-synthetic') returning id into lead;
 if public.aurora_convert_lead(wb,lead,'Synthetic consent',current_date,'qa-synthetic') is not null then raise exception 'Cross-company lead converted'; end if;
 converted:=public.aurora_convert_lead(wa,lead,'Synthetic consent',current_date,'qa-synthetic');
 if converted is null or public.aurora_convert_lead(wa,lead,'Synthetic consent',current_date,'qa-synthetic')<>converted then raise exception 'Conversion not idempotent'; end if;
 exported:=public.aurora_export_workspace(wa);
 if jsonb_array_length(exported->'aurora_candidates')<>1 or exported ? 'aurora_accounts' or exported::text like '%Other company test%' then raise exception 'Export boundary failed'; end if;
 if exists(select 1 from pg_class where relname in ('aurora_accounts','aurora_account_invites','aurora_workspaces','aurora_sourcing_leads','aurora_external_connections') and not relrowsecurity) then raise exception 'RLS missing'; end if;
 if has_table_privilege('anon','public.aurora_accounts','select') or has_table_privilege('authenticated','public.aurora_candidates','select') or has_function_privilege('anon','public.aurora_export_workspace(uuid)','execute') then raise exception 'Public access unexpectedly granted'; end if;
end $test$;
rollback;
select 'PASS: activation, renewal, replay prevention, last-admin guard, cross-company FKs, conversion, export, RLS and grants. All synthetic data rolled back.' as result;
