-- Run only after both WP1 migrations, while the new FaceID gateway is disabled.
-- No provider request, real key, face image or attendance write is involved.
begin;
set local statement_timeout='15s';
do $$
declare tenant uuid; before_enrollments bigint; before_attendance bigint;
begin
 select tenant_id into strict tenant from public.aurora_integration_settings where workspace_key='aurora';
 if exists(select 1 from public.aurora_faceid_settings where tenant_id=tenant and enabled) then
  raise exception 'Run this preflight before activating production FaceID';
 end if;
 select count(*) into before_enrollments from public.face_enrollments;
 select count(*) into before_attendance from public.asistencias;
 if has_table_privilege('anon','public.aurora_faceid_settings','SELECT')
 or has_table_privilege('authenticated','public.aurora_faceid_operations','INSERT')
 or has_function_privilege('anon','public.aurora_faceid_key(uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.aurora_set_faceid_enabled(uuid,boolean)','EXECUTE') then
  raise exception 'New FaceID objects must be private';
 end if;
 perform public.aurora_configure_faceid(tenant,gen_random_uuid()::text);
 if not exists(select 1 from public.aurora_faceid_settings where tenant_id=tenant and not enabled and secret_id is not null) then
  raise exception 'Saving a key must not activate the service';
 end if;
 perform public.aurora_set_faceid_enabled(tenant,true);
 if has_function_privilege('anon','public.registrar_checada_facial(uuid,numeric,numeric,numeric)','EXECUTE')
 or has_function_privilege('authenticated','public.registrar_checada_facial(uuid,numeric,numeric,numeric)','EXECUTE')
 or has_table_privilege('anon','public.face_enrollments','INSERT')
 or has_table_privilege('authenticated','public.face_enrollments','SELECT') then
  raise exception 'Legacy anonymous access remains open';
 end if;
 if not(select relrowsecurity from pg_class where oid='public.face_enrollments'::regclass) then raise exception 'RLS required'; end if;
 perform public.aurora_set_faceid_enabled(tenant,false);
 if has_function_privilege('anon','public.registrar_checada_facial(uuid,numeric,numeric,numeric)','EXECUTE') then
  raise exception 'Pausing must not restore anonymous access';
 end if;
 if (select count(*) from public.face_enrollments)<>before_enrollments or (select count(*) from public.asistencias)<>before_attendance then
  raise exception 'Cutover must preserve all enrollment and attendance records';
 end if;
end $$;
rollback;
select 'PASS: private objects, explicit activation, legacy access revoked, pause stays private, existing records retained. All changes rolled back.' as verification;
