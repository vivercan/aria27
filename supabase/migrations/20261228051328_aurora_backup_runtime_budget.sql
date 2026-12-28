-- Bound the service-only snapshot RPC without changing other API timeouts.
alter function public.aurora_backup_begin(uuid,text) set statement_timeout = '40s';
alter function public.aurora_backup_begin(uuid,text) set lock_timeout = '2s';
notify pgrst,'reload schema';
