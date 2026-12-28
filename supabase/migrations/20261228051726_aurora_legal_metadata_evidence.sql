begin;
create table public.legal_metadata_evidence (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references public.legal_documents(id),
 field_name text not null check(field_name in ('published_date','last_amendment')),
 value_date date not null, quote text not null,
 source_url text not null, content_hash text not null check(content_hash ~ '^[a-f0-9]{64}$'),
 completed_at timestamptz not null default now(),
 unique(document_id,field_name)
);
alter table public.legal_metadata_evidence enable row level security;
revoke all on public.legal_metadata_evidence from public,anon,authenticated;
grant select,insert on public.legal_metadata_evidence to service_role;

create function public.aurora_legal_complete_metadata(p_document_id uuid,p_hash text,p_evidence jsonb)
returns jsonb language plpgsql security invoker set search_path=public,pg_catalog as $$
declare original legal_documents%rowtype; item record; evidence_quote text; proposed date; parsed date;
 parts text[]; month_number integer; completed text[]:='{}'; values_readback jsonb; header text;
begin
 if jsonb_typeof(p_evidence) is distinct from 'object' or
   exists(select 1 from jsonb_object_keys(p_evidence) k where k not in ('published_date','last_amendment')) then
  raise exception 'Unsupported metadata fields';
 end if;
 select * into original from legal_documents where id=p_document_id for update;
 if not found or original.content_hash is distinct from p_hash then raise exception 'Original changed or absent'; end if;
 if original.review_status<>'no_revisado' then
  return jsonb_build_object('completed_fields','[]'::jsonb,'values','{}'::jsonb,'skipped','human_reviewed');
 end if;
 if original.source_url not in ('https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf',
   'https://www.diputados.gob.mx/LeyesBiblio/pdf/LSS.pdf','https://www.diputados.gob.mx/LeyesBiblio/pdf/CPEUM.pdf',
   'https://www.diputados.gob.mx/LeyesBiblio/pdf/LFTSE.pdf') then raise exception 'Unsupported metadata source'; end if;
 header:=left(split_part(original.full_text,E'\n\f\n',1),8000);
 header:=(regexp_split_to_array(header,'^[ \t]*art[ií]culo\y','im'))[1];
 for item in select key,value from jsonb_each(p_evidence) loop
  if (item.key='published_date' and original.published_date is not null) or
     (item.key='last_amendment' and original.last_amendment is not null) then continue; end if;
  evidence_quote:=item.value->>'quote';
  if jsonb_typeof(item.value) is distinct from 'object' or evidence_quote is null or
    length(evidence_quote) not between 15 and 600 or strpos(header,evidence_quote)=0 or
    coalesce(item.value->>'value_date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Literal header evidence required'; end if;
  proposed:=(item.value->>'value_date')::date;
  if item.key='published_date' then
   parts:=regexp_match(evidence_quote,'^(?:Nueva\s+Ley|Constituci[oó]n)\s+publicada\s+en\s+el\s+Diario\s+Oficial\s+de\s+la\s+Federaci[oó]n\s+el\s+([0-9]{1,2})[oº°]?\s+de\s+([a-z]+)\s+de\s+([0-9]{4})$','i');
   if parts is null then raise exception 'Explicit publication header required'; end if;
   month_number:=array_position(array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'],lower(parts[2]));
   if lower(parts[2])='setiembre' then month_number:=9; end if;
   if month_number is null then raise exception 'Unknown publication month'; end if;
   parsed:=make_date(parts[3]::integer,month_number,parts[1]::integer);
  else
   parts:=regexp_match(evidence_quote,'^[uú]ltimas?\s+reformas?(?:\s+publicadas?\s+en)?\s+D\.?O\.?F\.?\s*:?\s*([0-9]{1,2})[-/.]([0-9]{1,2})[-/.]([0-9]{4})$','i');
   if parts is null then raise exception 'Explicit amendment header required'; end if;
   parsed:=make_date(parts[3]::integer,parts[2]::integer,parts[1]::integer);
  end if;
  if parsed<>proposed or parsed<'1800-01-01'::date or parsed>(original.fetched_at at time zone 'UTC')::date then
   raise exception 'Metadata date differs from its literal evidence or consultation date';
  end if;
  if item.key='published_date' then update legal_documents set published_date=proposed where id=original.id and published_date is null;
  else update legal_documents set last_amendment=proposed where id=original.id and last_amendment is null; end if;
  insert into legal_metadata_evidence(document_id,field_name,value_date,quote,source_url,content_hash)
   values(original.id,item.key,proposed,evidence_quote,original.source_url,p_hash) on conflict(document_id,field_name) do nothing;
  completed:=array_append(completed,item.key);
 end loop;
 select jsonb_strip_nulls(jsonb_build_object('published_date',published_date,'last_amendment',last_amendment)) into values_readback
 from legal_documents where id=original.id;
 -- Quality text is unchanged. Remove only fields that were actually completed.
 if cardinality(completed)>0 then
  update legal_document_quality set missing_metadata=array(select m from unnest(missing_metadata) m where not m=any(completed)) where id=original.id;
  update legal_document_quality set issues=
    coalesce((select jsonb_agg(value) from jsonb_array_elements(issues) where value->>'code'<>'missing_legal_dates'),'[]'::jsonb) ||
    case when cardinality(missing_metadata)>0 then jsonb_build_array(jsonb_build_object('code','missing_legal_dates','detail','Fechas no determinadas: '||array_to_string(missing_metadata,', '))) else '[]'::jsonb end
  where id=original.id;
 end if;
 return jsonb_build_object('completed_fields',to_jsonb(completed),'values',values_readback,'legal_change_verified',false);
end $$;
revoke all on function public.aurora_legal_complete_metadata(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.aurora_legal_complete_metadata(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
