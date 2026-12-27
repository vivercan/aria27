-- Run with the database administrator against the applied migration.
-- All synthetic rows and their audit events are rolled back. Does not test
-- a browser session, two-tenant isolation, provider calls or real consent.
begin;
do $$
declare
  candidate uuid;
  study uuid;
  payload jsonb;
  stored jsonb;
  initial_time timestamptz;
  modified_time timestamptz;
  n integer;
begin
  select jsonb_build_object(
    'version',1,'purpose','SIMULACIÓN · prueba reversible','method','entrevista',
    'captured_on',null,'discrepancies','','follow_up','','reviewer_notes','',
    'sections',jsonb_object_agg(k,jsonb_build_object('status','pendiente','statement','','source','','checked_on',null))
  ) into payload
  from unnest(array['identity','residence','experience','education','income','expenses','references','documents']) k;

  insert into public.aurora_candidates(full_name,created_by,updated_by)
    values('SIMULACIÓN · Socioeconomic rollback','test-rollback','test-rollback') returning id into candidate;
  insert into public.aurora_evaluations(candidate_id,type,responsible,consent_reference,consent_date,created_by,updated_by,socioeconomic)
    values(candidate,'socioeconomico','SIMULACIÓN','SIM-AUT-ROLLBACK','2026-12-24','test-rollback','test-rollback',payload)
    returning id,updated_at into study,initial_time;
  select socioeconomic into stored from public.aurora_evaluations where id=study;
  if stored is distinct from payload then raise exception 'JSON round trip failed'; end if;

  update public.aurora_evaluations set provider='SIMULACIÓN · edición anterior' where id=study;
  select socioeconomic,updated_at into stored,modified_time from public.aurora_evaluations where id=study;
  if stored is distinct from payload then raise exception 'Omitted intake was lost'; end if;
  if modified_time = initial_time then raise exception 'Edit timestamp was not advanced'; end if;

  update public.aurora_evaluations set provider='conflict' where id=study and updated_at=initial_time;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Stale update was accepted'; end if;

  begin
    update public.aurora_evaluations set socioeconomic=jsonb_set(payload,'{version}','2') where id=study;
    raise exception 'Unsupported version accepted';
  exception when check_violation then null; end;
  begin
    update public.aurora_evaluations set socioeconomic=payload #- '{sections,identity}' where id=study;
    raise exception 'Missing section accepted';
  exception when check_violation then null; end;
  begin
    update public.aurora_evaluations set type='psicometrico' where id=study;
    raise exception 'Wrong study type accepted';
  exception when check_violation then null; end;
  begin
    update public.aurora_evaluations set socioeconomic=jsonb_set(payload,'{purpose}',to_jsonb(repeat('x',196609))) where id=study;
    raise exception 'Oversize payload accepted';
  exception when check_violation then null; end;

  update public.aurora_evaluations set socioeconomic=null where id=study;
  select socioeconomic into stored from public.aurora_evaluations where id=study;
  if stored is not null then raise exception 'Explicit removal failed'; end if;
  if not exists(select 1 from public.aurora_audit where record_id=study and actor='test-rollback' and action='UPDATE') then
    raise exception 'Audit actor missing';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.aurora_evaluations'::regclass)
    or has_table_privilege('anon','public.aurora_evaluations','SELECT')
    or has_table_privilege('authenticated','public.aurora_evaluations','SELECT')
    or not has_table_privilege('service_role','public.aurora_evaluations','UPDATE') then
    raise exception 'Private table privileges changed';
  end if;
end $$;
rollback;
select 'PASS: JSON round trip, omitted field, edit timestamp, stale update, version, section, type, size, explicit null, audit, private privileges' as result,
  (select count(*) from public.aurora_candidates where full_name='SIMULACIÓN · Socioeconomic rollback') as remaining_test_candidates,
  (select count(*) from public.aurora_evaluations where consent_reference='SIM-AUT-ROLLBACK') as remaining_test_studies;
