-- Isolated Aurora access: no users, roles or sessions are added to ARIA.
create table public.aurora_sessions (
 token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
 credential_version text not null check (credential_version ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 check (expires_at > created_at)
);
create index on public.aurora_sessions(expires_at);
create table public.aurora_login_limits (
 bucket_key text primary key check (bucket_key ~ '^[a-f0-9]{64}$'),
 window_start timestamptz not null,
 attempts integer not null check (attempts > 0)
);
alter table public.aurora_sessions enable row level security;
alter table public.aurora_login_limits enable row level security;
revoke all on public.aurora_sessions,public.aurora_login_limits from public,anon,authenticated;
grant select,insert,update on public.aurora_sessions to service_role;
grant select,insert,update on public.aurora_login_limits to service_role;

create function public.aurora_take_login_attempt(bucket_key text,max_attempts integer,window_seconds integer)
returns boolean language plpgsql security invoker set search_path=public as $$
declare checked_at timestamptz:=clock_timestamp(); attempt_count integer;
begin
 if max_attempts not between 1 and 100 or window_seconds not between 60 and 3600 then
  raise exception 'Invalid limit configuration';
 end if;
 insert into public.aurora_login_limits as limits(bucket_key,window_start,attempts)
 values (aurora_take_login_attempt.bucket_key,checked_at,1)
 on conflict on constraint aurora_login_limits_pkey do update
 set attempts=case when limits.window_start <= checked_at-make_interval(secs=>window_seconds) then 1 else least(limits.attempts+1,max_attempts+1) end,
     window_start=case when limits.window_start <= checked_at-make_interval(secs=>window_seconds) then checked_at else limits.window_start end
 returning attempts into attempt_count;
 return attempt_count <= max_attempts;
end $$;
revoke all on function public.aurora_take_login_attempt(text,integer,integer) from public,anon,authenticated;
grant execute on function public.aurora_take_login_attempt(text,integer,integer) to service_role;
comment on table public.aurora_sessions is 'Aurora-only opaque sessions; never used by ARIA authorization.';
notify pgrst,'reload schema';
