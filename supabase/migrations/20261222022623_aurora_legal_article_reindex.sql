begin;
-- Atomic replacement of an unreviewed extraction; original documents never change.
create function public.aurora_legal_reindex(document uuid, expected_hash text, items jsonb)
returns integer language plpgsql security invoker set search_path=public,pg_catalog as $$
declare n integer;
begin
  perform 1 from legal_documents where id=document and content_hash=expected_hash for update;
  if not found then raise exception 'Document/hash mismatch'; end if;
  if exists(select 1 from legal_articles where document_id=document and review_status<>'no_revisado') then
    raise exception 'Human-reviewed articles cannot be replaced by the loader';
  end if;
  if exists(select 1 from jsonb_array_elements(items) x where (x->>'document_id')::uuid<>document or x->>'review_status'<>'no_revisado' or x->>'source_content_hash'<>expected_hash) then
    raise exception 'Invalid article provenance';
  end if;
  if exists(select 1 from jsonb_array_elements(items) x join legal_documents d on d.id=document where x->>'source_url'<>d.source_url or substring(d.full_text from (x->>'char_start')::integer+1 for (x->>'char_end')::integer-(x->>'char_start')::integer)<>x->>'text') then
    raise exception 'Article is not an exact substring of the archived document';
  end if;
  delete from legal_articles where document_id=document;
  insert into legal_articles(id,source_url,fetched_at,content_hash,source_content_hash,jurisdiction,effective_date,last_amendment,review_status,notes,document_id,article_number,title,text,occurrence,section,char_start,char_end)
  select id,source_url,fetched_at,content_hash,source_content_hash,jurisdiction,effective_date,last_amendment,review_status,notes,document_id,article_number,title,text,occurrence,section,char_start,char_end
  from jsonb_populate_recordset(null::public.legal_articles,items);
  get diagnostics n=row_count;
  return n;
end;
$$;
revoke all on function public.aurora_legal_reindex(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.aurora_legal_reindex(uuid,text,jsonb) to service_role;
notify pgrst, 'reload schema';
commit;

