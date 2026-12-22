alter table public.nom_catalog drop constraint nom_catalog_status_check;
alter table public.nom_catalog add constraint nom_catalog_status_check check (status in ('vigente','derogada','vigencia_no_confirmada'));
alter table public.nom_catalog add column created_at timestamptz not null default now();
alter table public.template_catalog add column created_at timestamptz not null default now();
comment on column public.nom_catalog.status is 'vigente/derogada requires source evidence; historical entries awaiting reconciliation use vigencia_no_confirmada.';
