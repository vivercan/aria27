-- Additive capture field. Existing studies remain null; an old client omitting
-- this column must not clear a newer questionnaire. No policy or grant changes.
alter table public.aurora_evaluations add column socioeconomic jsonb;

alter table public.aurora_evaluations
  add constraint aurora_evaluations_socioeconomic_shape check (
    socioeconomic is null or ((
      type = 'socioeconomico'
      and jsonb_typeof(socioeconomic) = 'object'
      and socioeconomic -> 'version' = '1'::jsonb
      and octet_length(socioeconomic::text) <= 196608
      and socioeconomic ?& array['version','purpose','method','captured_on','sections','discrepancies','follow_up','reviewer_notes']
      and (socioeconomic - array['version','purpose','method','captured_on','sections','discrepancies','follow_up','reviewer_notes']) = '{}'::jsonb
      and jsonb_typeof(socioeconomic -> 'sections') = 'object'
      and ((socioeconomic -> 'sections') - array['identity','residence','experience','education','income','expenses','references','documents']) = '{}'::jsonb
      and jsonb_typeof(socioeconomic #> '{sections,identity}') = 'object'
      and jsonb_typeof(socioeconomic #> '{sections,residence}') = 'object'
      and jsonb_typeof(socioeconomic #> '{sections,experience}') = 'object'
      and jsonb_typeof(socioeconomic #> '{sections,education}') = 'object'
      and jsonb_typeof(socioeconomic #> '{sections,income}') = 'object'
      and jsonb_typeof(socioeconomic #> '{sections,expenses}') = 'object'
      and jsonb_typeof(socioeconomic #> '{sections,references}') = 'object'
      and jsonb_typeof(socioeconomic #> '{sections,documents}') = 'object'
    ) is true)
  );

comment on column public.aurora_evaluations.socioeconomic is
  'Versioned, optional, unverified socioeconomic intake. API validates fields, sources, dates and completeness. Same private access as evaluations; no automatic employment or credit decision.';

notify pgrst, 'reload schema';
