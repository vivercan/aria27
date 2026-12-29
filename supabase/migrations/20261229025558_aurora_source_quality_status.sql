-- Original extraction and technical review are independent states.
create or replace view public.legal_refresh_source_status with (security_invoker=true) as
select s.*,
 (s.last_original_hash is not null and
  (s.last_document_id is null or s.last_original_hash is distinct from s.last_hash)) as pending_extraction,
 (s.enabled and (s.last_checked_at is null or s.last_checked_at < now()-interval '36 hours')) as overdue,
 (s.last_document_id is not null and
  (qa.id is null or coalesce(cardinality(qa.flagged_pages),0)>0)) as pending_quality
from public.legal_refresh_sources s
left join public.legal_document_quality qa on qa.id=s.last_document_id;
revoke all on public.legal_refresh_source_status from public,anon,authenticated;
grant select on public.legal_refresh_source_status to service_role;
