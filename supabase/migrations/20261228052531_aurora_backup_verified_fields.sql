-- A verified checkpoint must carry a complete, valid private copy reference.
alter table public.aurora_backup_items add constraint aurora_backup_verified_copy_complete check (
 status <> 'verified' or (
  backup_path is not null and backup_path like 'aurora-v1/'||run_id::text||'/items/%'
  and sha256 is not null and sha256 ~ '^[a-f0-9]{64}$'
  and size_bytes is not null and size_bytes >= 0
  and verified_at is not null
 )
);
notify pgrst,'reload schema';
