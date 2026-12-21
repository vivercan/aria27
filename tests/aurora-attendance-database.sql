-- Integration verification AFTER migration, with a rollback. Never uploads biometrics.
-- Requires one existing ARIA employee with attendance who has not yet been linked.
-- Run as database owner in Supabase SQL editor. No ARIA source rows are changed.
begin;
set local statement_timeout='20s';
do $$
declare tenant uuid; source_row record; person uuid; run_id uuid; destination uuid;
 before_count bigint; after_count bigint; before_events bigint; reader uuid; result text; t text;
begin
 select tenant_id into tenant from public.aurora_integration_settings where workspace_key='aurora';
 if tenant is null then raise exception 'Apply WP1 migration first'; end if;
 select a.id,a.employee_id,a.fecha into source_row from public.asistencias a
  where a.hora_entrada is not null and not exists(select 1 from public.aurora_employee_links l where l.tenant_id=tenant and l.aria_employee_id=a.employee_id)
  order by a.fecha desc limit 1;
 if not found then raise exception 'Fixture requires an unlinked ARIA employee with attendance; do not invent a production source record'; end if;
 update public.aurora_integration_settings set enabled=true where tenant_id=tenant;
 person:=public.aurora_link_employee(tenant,source_row.employee_id,null);
 if public.aurora_link_employee(tenant,source_row.employee_id,null)<>person then raise exception 'Link is not idempotent'; end if;
 insert into public.aurora_sync_runs(tenant_id,date_from,date_to) values(tenant,source_row.fecha,source_row.fecha) returning id into run_id;
 perform public.aurora_sync_attendance(tenant,run_id);
 select time_entry_id into destination from public.aurora_attendance_imports where tenant_id=tenant and aria_attendance_id=source_row.id;
 if destination is null then raise exception 'Source attendance was not imported'; end if;
 select count(*) into before_count from public.aurora_time_entries where person_id=person;
 select count(*) into before_events from public.aurora_attendance_events where tenant_id=tenant and aria_employee_id=source_row.employee_id;
 insert into public.aurora_sync_runs(tenant_id,date_from,date_to) values(tenant,source_row.fecha,source_row.fecha) returning id into run_id;
 perform public.aurora_sync_attendance(tenant,run_id);
 select count(*) into after_count from public.aurora_time_entries where person_id=person;
 if before_count<>after_count then raise exception 'Double sync duplicated a time entry'; end if;
 if (select count(*) from public.aurora_attendance_events where tenant_id=tenant and aria_employee_id=source_row.employee_id)<>before_events then raise exception 'Double sync duplicated an event'; end if;
 -- Emulate a previous snapshot; never modify the actual ARIA source.
 update public.aurora_attendance_imports set source_snapshot='{}'::jsonb where tenant_id=tenant and aria_attendance_id=source_row.id;
 update public.aurora_time_entries set notes='Preserve this manual correction',correction_reason='Rollback verification' where id=destination;
 insert into public.aurora_sync_runs(tenant_id,date_from,date_to) values(tenant,source_row.fecha,source_row.fecha) returning id into run_id;
 perform public.aurora_sync_attendance(tenant,run_id);
 if (select notes from public.aurora_time_entries where id=destination)<>'Preserve this manual correction' then raise exception 'Manual correction was overwritten'; end if;
 if not exists(select 1 from public.aurora_sync_issues where tenant_id=tenant and aria_attendance_id=source_row.id and reason='manual_edit_conflict' and resolved_at is null) then raise exception 'Manual conflict not reported'; end if;
 reader:=public.aurora_create_reader(tenant,'Rollback test','generic','Synthetic fixture',repeat('c',64));
 result:=public.aurora_receive_reader(reader,'fixture',repeat('a',64),'{"event_id":"fixture"}');
 if result<>'accepted_test' then raise exception 'Reader event not accepted'; end if;
 if public.aurora_receive_reader(reader,'fixture',repeat('a',64),'{"event_id":"fixture"}')<>'duplicate' then raise exception 'Reader retry not deduplicated'; end if;
 if public.aurora_receive_reader(reader,'fixture',repeat('b',64),'{"event_id":"fixture"}')<>'conflict' then raise exception 'Reader replay conflict not detected'; end if;
 if exists(select 1 from public.aurora_reader_key(reader) where secret<>repeat('c',64)) then raise exception 'Vault round trip failed'; end if;
 foreach t in array array['aurora_integration_settings','aurora_employee_links','aurora_sync_runs','aurora_attendance_imports','aurora_sync_issues','aurora_attendance_events','aurora_biometric_readers','aurora_reader_receipts','aurora_recovery_contacts','aurora_recovery_tokens'] loop
  if has_table_privilege('anon','public.'||t,'SELECT') or has_table_privilege('authenticated','public.'||t,'SELECT') then raise exception 'Public access on %',t; end if;
  if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) then raise exception 'RLS disabled on %',t; end if;
 end loop;
 if has_function_privilege('anon','public.aurora_reader_key(uuid)','EXECUTE') then raise exception 'Public secret RPC'; end if;
 insert into public.aurora_recovery_contacts(tenant_id,pending_email) values(tenant,'synthetic@example.test') on conflict(tenant_id) do update set pending_email=excluded.pending_email;
 insert into public.aurora_recovery_tokens(token_hash,tenant_id,email,purpose,credential_version) values(repeat('d',64),tenant,'synthetic@example.test','verify_email','fixture-version');
 if public.aurora_redeem_recovery(repeat('d',64),'fixture-version')<>'verify_email' then raise exception 'Email confirmation failed'; end if;
 if public.aurora_redeem_recovery(repeat('d',64),'fixture-version') is not null then raise exception 'Email token reused'; end if;
 insert into public.aurora_recovery_tokens(token_hash,tenant_id,email,purpose,credential_version) values(repeat('e',64),tenant,'synthetic@example.test','recover','fixture-version');
 if public.aurora_redeem_recovery(repeat('e',64),'wrong-version') is not null then raise exception 'Credential version was ignored'; end if;
 if public.aurora_redeem_recovery(repeat('e',64),'fixture-version')<>'recover' then raise exception 'Recovery failed'; end if;
 if public.aurora_redeem_recovery(repeat('e',64),'fixture-version') is not null then raise exception 'Recovery token reused'; end if;
end $$;
select 'PASS: rollback suite reached the end; no production test rows will remain' as verification;
rollback;
