-- Aurora credentials are isolated from ARIA users and attendance records.
create table public.aurora_passkeys (
  id uuid primary key default gen_random_uuid(),
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0 check(counter >= 0),
  transports text[] not null default '{}',
  rp_id text not null,
  credential_version text not null,
  device_name text not null check(char_length(device_name) between 1 and 80),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create table public.aurora_passkey_challenges (
  id uuid primary key default gen_random_uuid(),
  challenge text not null,
  purpose text not null check(purpose in ('register','authenticate')),
  origin text not null,
  rp_id text not null,
  session_hash text,
  credential_version text not null,
  expires_at timestamptz not null default now()+interval '5 minutes',
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index aurora_passkey_expiry_idx on public.aurora_passkey_challenges(expires_at);
alter table public.aurora_passkeys enable row level security;
alter table public.aurora_passkey_challenges enable row level security;
revoke all on public.aurora_passkeys, public.aurora_passkey_challenges from public, anon, authenticated;
grant select,insert,update,delete on public.aurora_passkeys, public.aurora_passkey_challenges to service_role;
comment on table public.aurora_passkeys is 'Public credential material only. No fingerprints or facial images. Access requires Aurora server authentication.';
