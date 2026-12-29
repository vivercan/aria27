import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { readFile } from 'node:fs/promises';
/** Isolated PostgreSQL: actual archive/ingestion/experience migrations, synthetic tenancy only. */
export async function createLegalTestDb() {
  const db=new PGlite({extensions:{pg_trgm}});
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema extensions; create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table aurora_workspaces(id uuid primary key,name text);
    create table aurora_accounts(id uuid primary key,workspace_id uuid references aurora_workspaces(id),name text,active boolean default true,unique(workspace_id,id));`);
  for(const name of ['20261222021556_aurora_legal_content_archive.sql','20261222023235_aurora_legal_catalog_unknown_status.sql','20261222024029_aurora_legal_verification_views.sql','20261228044103_aurora_legal_ingestion.sql','20261228044115_aurora_legal_experience.sql','20261229025558_aurora_source_quality_status.sql']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
  }
  return db;
}
