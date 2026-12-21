create table public.aurora_communications (
 id uuid primary key, candidate_id uuid not null references public.aurora_candidates(id),
 kind text not null check(kind in ('request_info','request_study','dossier')),
 recipient text not null, subject text not null, body text not null, final_text text not null,
 document_ids uuid[] not null default '{}', evaluation_ids uuid[] not null default '{}', include_profile boolean not null default false,
 attachments jsonb not null default '[]'::jsonb check(jsonb_typeof(attachments)='array'),
 responsible text not null check(length(trim(responsible))>0), consent_reference text not null default '', consent_date date,
 from_address text not null, reply_to text not null default '',
 status text not null default 'draft' check(status in ('draft','sending','accepted','delivered','bounced','complained','failed','uncertain')),
 provider_id text unique, provider_event text, error_code text,
 reviewed_at timestamptz, attempted_at timestamptz,
 created_by text not null, updated_by text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check((kind='request_info' and not include_profile and cardinality(document_ids)=0 and cardinality(evaluation_ids)=0) or (length(trim(consent_reference))>0 and consent_date is not null))
);
create index aurora_communications_candidate_idx on public.aurora_communications(candidate_id,created_at desc);
alter table public.aurora_communications enable row level security;
revoke all on table public.aurora_communications from public,anon,authenticated;
grant select,insert,update on table public.aurora_communications to service_role;
create trigger aurora_touch before update on public.aurora_communications for each row execute function public.aurora_touch();
create trigger aurora_audit after insert or update on public.aurora_communications for each row execute function public.aurora_record_audit();
alter table public.aurora_templates add column jurisdiction text not null default 'MX'
 check(jurisdiction in ('MX','AGU','BCN','BCS','CAM','CHP','CHH','CMX','COA','COL','DUR','GUA','GRO','HID','JAL','MEX','MIC','MOR','NAY','NLE','OAX','PUE','QUE','ROO','SLP','SIN','SON','TAB','TAM','TLA','VER','YUC','ZAC'));
notify pgrst,'reload schema';
