import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const migration = (name: string) => readFileSync(`supabase/migrations/${name}.sql`, "utf8");
let db: PGlite;
const wa = "90000000-0000-4000-8000-000000000001", wb = "90000000-0000-4000-8000-000000000002";
const ca = "10000000-0000-4000-8000-000000000001", cb = "10000000-0000-4000-8000-000000000002";
const aa = "20000000-0000-4000-8000-000000000001", ab = "20000000-0000-4000-8000-000000000002";
const da = "30000000-0000-4000-8000-000000000001", dv = "30000000-0000-4000-8000-000000000002";
const req = "40000000-0000-4000-8000-000000000001";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema storage; create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]); create table public.aurora_integration_settings(workspace_key text,tenant_id uuid); insert into public.aurora_integration_settings values('aurora','${wa}'); create table public.aurora_sessions(token_hash text,revoked_at timestamptz);`);
  for (const name of ["20261221031148_aurora_rh_workspace", "20261221044000_aurora_settings_templates", "20261221052235_aurora_candidate_communications", "20261227170326_aurora_workspace_accounts"]) await db.exec(migration(name));
  await db.exec(`insert into aurora_workspaces(id,name) values('${wb}','Synthetic B'); insert into aurora_accounts(id,workspace_id,username,name,role) values('${aa}','${wa}','synthetic.a','A','editor'),('${ab}','${wb}','synthetic.b','B','editor'); insert into aurora_candidates(id,workspace_id,full_name,email,phone,created_by,updated_by) values('${ca}','${wa}','Synthetic A','same@example.invalid','55 1234-5678','qa','qa'),('${cb}','${wb}','Synthetic B','same@example.invalid','5512345678','qa','qa');`);
  await db.exec(migration("20261228044128_aurora_operations"));
  await db.exec(migration("20261229025318_aurora_draft_conflict_http"));
  await db.exec("set role service_role;");
}, 30000);
afterAll(async () => { await db?.close(); });
describe("Actual additive RH migration in isolated PostgreSQL", () => {
  it("does not invent historical stage age and records only observed changes", async () => {
    const old = await db.query<{ stage_entered_at: string | null }>(`select stage_entered_at from aurora_candidates where id='${ca}'`);
    expect(old.rows[0].stage_entered_at).toBeNull();
    await db.query(`update aurora_candidates set stage_entered_at='2000-01-01',follow_up_on='2026-12-28' where id='${ca}'`);
    expect((await db.query(`select stage_entered_at from aurora_candidates where id='${ca}'`)).rows[0]).toEqual({ stage_entered_at: null });
    await db.query(`update aurora_candidates set stage='entrevista' where id='${ca}'`);
    expect((await db.query(`select stage_entered_at is not null recorded from aurora_candidates where id='${ca}'`)).rows[0]).toEqual({ recorded: true });
  });
  it("isolates duplicate contacts and rejects cross-company responsibility/agenda", async () => {
    expect((await db.query<{ id: string }>(`select * from aurora_candidate_duplicates('${wa}','SAME@example.invalid','5512345678',null)`)).rows.map(r => r.id)).toEqual([ca]);
    expect((await db.query(`select * from aurora_candidate_duplicates('${wa}','same@example.invalid','5512345678','${ca}')`)).rows).toEqual([]);
    await expect(db.query(`update aurora_candidates set assigned_account_id='${ab}' where id='${ca}'`)).rejects.toMatchObject({ code: "23503" });
    await expect(db.query(`insert into aurora_agenda(workspace_id,title,kind,starts_at,candidate_id,created_by,updated_by) values('${wa}','Synthetic','entrevista','2026-12-28T10:00:00-06:00','${cb}','qa','qa')`)).rejects.toMatchObject({ code: "23503" });
    await db.query(`insert into aurora_agenda(workspace_id,title,kind,starts_at,candidate_id,assigned_account_id,created_by,updated_by) values('${wa}','Synthetic interview','entrevista','2026-12-28T10:00:00-06:00','${ca}','${aa}','qa','qa')`);
  });
  it("preserves originals, linear versions and dossier/company boundaries", async () => {
    await db.query(`insert into aurora_documents(id,workspace_id,candidate_id,name,storage_path,mime_type,size_bytes,expires_on,created_by,updated_by) values('${da}','${wa}','${ca}','Original','documents/${wa}/${da}.pdf','application/pdf',10,'2026-12-01','qa','qa')`);
    await db.query(`insert into aurora_documents(id,workspace_id,candidate_id,name,storage_path,mime_type,size_bytes,supersedes_id,created_by,updated_by) values('${dv}','${wa}','${ca}','Version','documents/${wa}/${dv}.pdf','application/pdf',11,'${da}','qa','qa')`);
    await expect(db.query(`update aurora_documents set storage_path='changed' where id='${da}'`)).rejects.toThrow("immutable");
    await expect(db.query(`insert into aurora_documents(workspace_id,name,storage_path,mime_type,size_bytes,supersedes_id,created_by,updated_by) values('${wa}','Wrong dossier','wrong','application/pdf',11,'${da}','qa','qa')`)).rejects.toThrow("same dossier");
    await expect(db.query(`insert into aurora_documents(workspace_id,candidate_id,name,storage_path,mime_type,size_bytes,supersedes_id,created_by,updated_by) values('${wa}','${ca}','Duplicate branch','branch','application/pdf',11,'${da}','qa','qa')`)).rejects.toMatchObject({ code: "23505" });
    expect((await db.query<{ id: string }>(`select id from aurora_document_versions('${wa}','${dv}')`)).rows.map(r => r.id)).toEqual([da, dv]);
    expect((await db.query(`select id from aurora_document_versions('${wb}','${dv}')`)).rows).toEqual([]);
  });
  it("saves private drafts separately and rejects a stale retry", async () => {
    const save = (principal: string, revision: number) => db.query(`select * from aurora_save_draft($1,$2,'candidates:new','candidates',null,null,$3,'{"full_name":"Synthetic unfinished"}',$4)`, [wa, principal, req, revision]);
    await save("account:" + aa, 0); await save("owner:synthetic", 0);
    await expect(save("account:" + aa, 0)).rejects.toMatchObject({ code: "PT409" });
    await save("account:" + aa, 1);
    await expect(save("account:" + aa, 1)).rejects.toMatchObject({ code: "PT409" });
    const rows = (await db.query<{ principal_key: string; revision: number }>(`select principal_key,revision from aurora_drafts where workspace_id='${wa}' order by principal_key`)).rows;
    expect(rows).toHaveLength(2); expect(rows.find(r => r.principal_key === "account:" + aa)?.revision).toBe(2);
  });
  it("shows due internal work while ignoring replaced originals and other companies", async () => {
    await db.query(`update aurora_candidates set follow_up_on='2026-12-01' where id='${cb}'`);
    const items = (await db.query<{ kind: string; record_id: string }>(`select * from aurora_operations_attention('${wa}','2026-12-27','2027-01-03')`)).rows;
    expect(items.some(i => i.record_id === ca)).toBe(true); expect(items.some(i => i.record_id === cb || i.record_id === da)).toBe(false); expect(items.some(i => i.kind === "agenda")).toBe(true);
  });
  it("keeps seven-day attention boundaries in Mexico time, including year rollover", async () => {
    const prefix = "51000000-0000-4000-8000-";
    const key = (n: number) => prefix + String(n).padStart(12, "0");
    await db.exec("begin");
    try {
      for (const [n, due] of [[1, "2026-12-26"], [2, "2026-12-27"], [3, "2027-01-03"], [4, "2027-01-04"], [5, null]] as const) {
        await db.query("insert into aurora_candidates(id,workspace_id,full_name,follow_up_on,created_by,updated_by) values($1,$2,$3,$4,'qa','qa')", [key(n), wa, "Synthetic boundary " + n, due]);
      }
      for (const [n, instant] of [[6, "2026-12-27T05:59:59Z"], [7, "2026-12-27T06:00:00Z"], [8, "2027-01-04T05:59:59Z"], [9, "2027-01-04T06:00:00Z"]] as const) {
        await db.query("insert into aurora_agenda(id,workspace_id,title,kind,starts_at,created_by,updated_by) values($1,$2,$3,'entrevista',$4,'qa','qa')", [key(n), wa, "Synthetic midnight " + n, instant]);
      }
      const rows = (await db.query<{ record_id: string; date: string; overdue: boolean }>("select * from aurora_operations_attention($1,'2026-12-27','2027-01-03')", [wa])).rows.filter(row => row.record_id.startsWith(prefix));
      expect(rows.map(row => row.record_id).sort()).toEqual([1, 2, 3, 6, 7, 8].map(key).sort());
      const byId = new Map(rows.map(row => [row.record_id, row]));
      expect(byId.get(key(1))).toMatchObject({ date: "2026-12-26", overdue: true });
      expect(byId.get(key(2))).toMatchObject({ date: "2026-12-27", overdue: false });
      expect(byId.get(key(3))).toMatchObject({ date: "2027-01-03", overdue: false });
      expect(byId.get(key(6))).toMatchObject({ date: "2026-12-26", overdue: true });
      expect(byId.get(key(7))).toMatchObject({ date: "2026-12-27", overdue: false });
      expect(byId.get(key(8))).toMatchObject({ date: "2027-01-03", overdue: false });
      expect((await db.query<{ record_id: string }>("select * from aurora_operations_attention($1,'2026-12-27','2027-01-03')", [wb])).rows.some(row => row.record_id.startsWith(prefix))).toBe(false);
    } finally { await db.exec("rollback"); }
  });
  it("persists a same-company vacancy assignee and rejects a foreign account without changing it", async () => {
    const vacancy = "52000000-0000-4000-8000-000000000001";
    await db.query("insert into aurora_vacancies(id,workspace_id,title,created_by,updated_by) values($1,$2,'Synthetic assignment','qa','qa')", [vacancy, wa]);
    await db.query("update aurora_vacancies set assigned_account_id=$1,document_checklist='[\"CV\",\"Autorización\"]' where id=$2", [aa, vacancy]);
    await expect(db.query("update aurora_vacancies set assigned_account_id=$1 where id=$2", [ab, vacancy])).rejects.toMatchObject({ code: "23503" });
    expect((await db.query("select assigned_account_id,document_checklist from aurora_vacancies where id=$1 and workspace_id=$2", [vacancy, wa])).rows).toEqual([{ assigned_account_id: aa, document_checklist: ["CV", "Autorización"] }]);
  });
  it("distinguishes current expired, upcoming and undated originals without inventing dates", async () => {
    const prefix = "53000000-0000-4000-8000-";
    const key = (n: number) => prefix + String(n).padStart(12, "0");
    await db.exec("begin");
    try {
      for (const [n, expires] of [[1, "2026-12-26"], [2, "2027-01-03"], [3, null], [4, "2027-01-04"]] as const) {
        await db.query("insert into aurora_documents(id,workspace_id,candidate_id,name,storage_path,mime_type,size_bytes,expires_on,created_by,updated_by) values($1,$2,$3,$4,$5,'text/plain',1,$6,'qa','qa')", [key(n), wa, ca, "Synthetic expiry " + n, "documents/" + wa + "/" + key(n) + ".txt", expires]);
      }
      const rows = (await db.query<{ record_id: string; date: string; overdue: boolean }>("select * from aurora_operations_attention($1,'2026-12-27','2027-01-03')", [wa])).rows.filter(row => row.record_id.startsWith(prefix));
      expect(rows.map(row => ({ id: row.record_id, date: row.date, overdue: row.overdue }))).toEqual([
        { id: key(1), date: "2026-12-26", overdue: true }, { id: key(2), date: "2027-01-03", overdue: false },
      ]);
      expect((await db.query("select expires_on from aurora_documents where id=$1", [key(3)])).rows).toEqual([{ expires_on: null }]);
    } finally { await db.exec("rollback"); }
  });
  it("exposes neither tables nor RPCs to public browser roles", async () => {
    expect((await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where relname in ('aurora_agenda','aurora_drafts')")).rows.every(r => r.relrowsecurity)).toBe(true);
    const result = await db.query<{ table_access: boolean; rpc_access: boolean }>("select has_table_privilege('authenticated','aurora_drafts','select') table_access,has_function_privilege('anon','aurora_operations_attention(uuid,date,date)','execute') rpc_access");
    expect(result.rows[0]).toEqual({ table_access: false, rpc_access: false });
  });
});
