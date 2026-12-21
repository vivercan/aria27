-- Reversible integration verification: every test record is rolled back.
begin;
set local role service_role;
do $$
declare v uuid; c uuid; p uuid; e uuid; t uuid; stamp timestamptz; hits integer;
begin
 insert into public.aurora_vacancies(title,created_by,updated_by) values('QA temporal logística','qa-rollback','qa-rollback') returning id into v;
 update public.aurora_vacancies set title='QA temporal transporte' where id=v;
 insert into public.aurora_candidates(full_name,desired_role,skills,vacancy_id,created_by,updated_by) values('QA temporal','Operador','Logística transporte',v,'qa-rollback','qa-rollback') returning id into c;
 select count(*) into hits from public.aurora_candidates where id=c and search_text @@ websearch_to_tsquery('spanish','logística');
 if hits<>1 then raise exception 'Candidate search failed'; end if;
 insert into public.aurora_evaluations(candidate_id,type,responsible,consent_reference,consent_date,created_by,updated_by) values(c,'psicometrico','QA','Consentimiento de prueba',current_date,'qa-rollback','qa-rollback') returning id into e;
 begin
  update public.aurora_evaluations set status='completado' where id=e;
  raise exception 'Incomplete evaluation was accepted';
 exception when check_violation then null;
 end;
 update public.aurora_evaluations set status='completado',completed_on=current_date,findings='Prueba técnica',source_reference='Evidencia técnica',instrument='Instrumento de prueba' where id=e;
 insert into public.aurora_people(full_name,position,created_by,updated_by) values('QA temporal','Prueba','qa-rollback','qa-rollback') returning id into p;
 insert into public.aurora_time_entries(person_id,work_date,start_time,created_by,updated_by) values(p,current_date,'08:00','qa-rollback','qa-rollback') returning id,updated_at into t,stamp;
 begin
  update public.aurora_time_entries set end_time='17:00' where id=t;
  raise exception 'Correction without reason was accepted';
 exception when raise_exception then
  if sqlerrm<>'A correction reason is required' then raise; end if;
 end;
 update public.aurora_time_entries set end_time='17:00',correction_reason='Verificación técnica' where id=t and updated_at=stamp;
 select count(*) into hits from public.aurora_audit where record_id=t and action='UPDATE' and previous_time_entry->>'end_time'='';
 if hits<>1 then raise exception 'Original time entry was not preserved'; end if;
 update public.aurora_time_entries set end_time='18:00',correction_reason='Escritura obsoleta' where id=t and updated_at=stamp;
 get diagnostics hits=row_count;
 if hits<>0 then raise exception 'Stale write was accepted'; end if;
end $$;
select 'PASS: search, inserts, updates, consent/completion constraints, correction audit, stale-write protection' as verification;
rollback;
