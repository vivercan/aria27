import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from "vitest";
import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {NextRequest} from "next/server";
import {emptyWorkspace} from "@/lib/aurora/workspace";
const auth=vi.hoisted(()=>({allowed:true,workspace:"",email:"qa50_settings_a@example.invalid",role:"admin",from:vi.fn()}));
vi.mock("@/lib/aurora/access",()=>({AURORA_SESSION_COOKIE:"aurora",verifyAuroraSession:async()=>auth.allowed?{workspace_id:auth.workspace,account_id:"80000000-0000-4000-8000-000000000051",email:auth.email,name:"Synthetic settings",role:auth.role}:null}));
vi.mock("@/lib/rate-limit",()=>({checkRateLimit:()=>({allowed:true})}));
vi.mock("@/lib/supabase-server",()=>({getSupabaseAdmin:()=>({from:auth.from})}));
import {GET,PATCH} from "../app/api/aurora/settings/route";
let db:PGlite,companyA:string,companyB:string;
const legacy="90000000-0000-4000-8000-000000000051";
type Row=Record<string,unknown>;
const allowedColumns=new Set(["id","workspace_id","key","data","created_by","updated_by","created_at","updated_at"]);
const column=(name:string)=>{if(!allowedColumns.has(name))throw new Error("Unexpected test column");return name;};
// The route and tenant-scoping proxy are real. This small PostgREST adapter
// executes against PostgreSQL with the repository's actual migrations.
class Query{
 operation="select";columns="data,updated_at";values:Row={};filters:[string,unknown][]=[];
 constructor(table:string){if(table!=="aurora_workspace_settings")throw new Error("Unexpected test table");}
 select(columns:string){this.columns=columns;return this;}
 eq(key:string,value:unknown){this.filters.push([column(key),value]);return this;}
 insert(values:Row){this.operation="insert";this.values=values;return this;}
 update(values:Row){this.operation="update";this.values=values;return this;}
 maybeSingle(){return this.execute(false);}
 single(){return this.execute(true);}
 async execute(required:boolean){
  const params:unknown[]=[];
  const bind=(value:unknown)=>{params.push(value!==null&&typeof value==="object"?JSON.stringify(value):value);return "$"+params.length;};
  const projection=this.columns.split(",").map(value=>column(value)).map(value=>value==="updated_at"?"to_jsonb(updated_at) as updated_at":value).join(",");
  const entries=Object.entries(this.values);
  let query:string;
  if(this.operation==="insert"){
   query="insert into public.aurora_workspace_settings ("+entries.map(([key])=>column(key)).join(",")+") values ("+entries.map(([,value])=>bind(value)).join(",")+") returning "+projection;
  }else{
   const assignments=entries.map(([key,value])=>column(key)+"="+bind(value)).join(",");
   const where=this.filters.map(([key,value])=>key+"="+bind(value)).join(" and ")||"true";
   query=this.operation==="update"?"update public.aurora_workspace_settings set "+assignments+" where "+where+" returning "+projection:"select "+projection+" from public.aurora_workspace_settings where "+where;
  }
  try{
   const result=await db.query<Row>(query,params);
   if(result.rows.length>1||(required&&result.rows.length!==1))return {data:null,error:{code:"PGRST116"}};
   return {data:result.rows[0]||null,error:null};
  }catch(error){return {data:null,error:{code:(error as {code?:string}).code||"DATABASE_FAILURE"}};}
 }
}
const request=(body?:unknown)=>new NextRequest("https://aurora.jjcrm27.com/api/aurora/settings",body===undefined?undefined:{method:"PATCH",headers:{origin:"https://aurora.jjcrm27.com","content-type":"application/json"},body:JSON.stringify(body)});
const patch=(values:Row,updated_at:string|null)=>PATCH(request({values,updated_at}));
beforeAll(async()=>{
 db=new PGlite();
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);create table public.aurora_integration_settings(workspace_key text,tenant_id uuid);create table public.aurora_sessions(token_hash text,revoked_at timestamptz);");
 await db.query("insert into public.aurora_integration_settings values('aurora',$1)",[legacy]);
 for(const file of ["20261221031148_aurora_rh_workspace","20261221044000_aurora_settings_templates","20261221052235_aurora_candidate_communications","20261227170326_aurora_workspace_accounts"])await db.exec(readFileSync("supabase/migrations/"+file+".sql","utf8"));
 await db.query("update public.aurora_workspace_settings set data=$1 where workspace_id=$2",[JSON.stringify({company_name:"Existing legacy company",legal_name:"Preserve existing values"}),legacy]);
 await db.exec("set role service_role");
},30000);
afterAll(async()=>{await db?.close();});
beforeEach(async()=>{
 companyA=randomUUID();companyB=randomUUID();
 await db.query("insert into public.aurora_workspaces(id,name) values($1,'Synthetic company A'),($2,'Synthetic company B')",[companyA,companyB]);
 auth.allowed=true;auth.workspace=companyA;auth.email="qa50_settings_a@example.invalid";auth.role="admin";auth.from.mockReset();auth.from.mockImplementation((table:string)=>new Query(table));
});
describe("Workspace settings API with actual isolated PostgreSQL constraints",()=>{
 it("returns empty unsaved settings for a company with no row without copying the legacy settings or writing on GET",async()=>{
  const response=await GET(request());expect(response.status).toBe(200);expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({settings:emptyWorkspace(),updated_at:null});
  expect((await db.query("select id from public.aurora_workspace_settings where workspace_id=$1",[companyA])).rows).toEqual([]);
  const preserved=await db.query<{data:Row}>("select data from public.aurora_workspace_settings where workspace_id=$1",[legacy]);
  expect(preserved.rows[0].data).toEqual({company_name:"Existing legacy company",legal_name:"Preserve existing values"});
 });
 it("creates independent first settings and identifiers for each company, then reads only that company's values",async()=>{
  const a=await patch({company_name:"Synthetic A",departments:["QA A"]},null);expect(a.status).toBe(200);const firstA=await a.json();
  expect(firstA.settings.company_name).toBe("Synthetic A");expect(firstA.updated_at).toEqual(expect.any(String));
  auth.workspace=companyB;auth.email="qa50_settings_b@example.invalid";
  expect(await (await GET(request())).json()).toEqual({settings:emptyWorkspace(),updated_at:null});
  const b=await patch({company_name:"Synthetic B",contact_email:"b@example.invalid"},null);expect(b.status).toBe(200);
  expect((await (await GET(request())).json()).settings.company_name).toBe("Synthetic B");
  auth.workspace=companyA;
  expect(await (await GET(request())).json()).toEqual(firstA);
  const rows=(await db.query<{id:string;workspace_id:string;created_by:string;data:Row}>("select id,workspace_id,created_by,data from public.aurora_workspace_settings where workspace_id in ($1,$2)",[companyA,companyB])).rows;
  expect(rows).toHaveLength(2);expect(new Set(rows.map(row=>row.id)).size).toBe(2);
  expect(rows.find(row=>row.workspace_id===companyA)?.created_by).toBe("qa50_settings_a@example.invalid");
  expect(rows.find(row=>row.workspace_id===companyB)?.created_by).toBe("qa50_settings_b@example.invalid");
 });
 it("uses the saved revision for updates and preserves values when an old editor retries",async()=>{
  const first=await (await patch({company_name:"Original"},null)).json();
  const updated=await patch({company_name:"Edited"},first.updated_at);expect(updated.status).toBe(200);const fresh=await updated.json();
  expect((await patch({company_name:"Stale"},first.updated_at)).status).toBe(409);
  expect((await patch({company_name:"Duplicate first save"},null)).status).toBe(409);
  expect(await (await GET(request())).json()).toEqual(fresh);
  expect((await db.query("select id from public.aurora_workspace_settings where workspace_id=$1",[companyA])).rows).toHaveLength(1);
 });
 it("does not create settings from another company's revision or expose its data",async()=>{
  const first=await (await patch({company_name:"Only A"},null)).json();auth.workspace=companyB;
  expect((await patch({company_name:"Foreign revision"},first.updated_at)).status).toBe(409);
  expect(await (await GET(request())).json()).toEqual({settings:emptyWorkspace(),updated_at:null});
  auth.workspace=companyA;expect(await (await GET(request())).json()).toEqual(first);
 });
 it("allows only one winner when two administrators both observed an absent row",async()=>{
  const responses=await Promise.all([patch({company_name:"First capture"},null),patch({company_name:"Second capture"},null)]);
  expect(responses.map(response=>response.status).sort()).toEqual([200,409]);
  const actual=await (await GET(request())).json();expect(["First capture","Second capture"]).toContain(actual.settings.company_name);
  expect((await db.query("select id from public.aurora_workspace_settings where workspace_id=$1",[companyA])).rows).toHaveLength(1);
 });
 it("rejects client-supplied identity/scope and requires an explicit first-save revision",async()=>{
  for(const body of [{values:{company_name:"Injected"},updated_at:null,workspace_id:companyB},{values:{company_name:"Injected",id:companyB},updated_at:null},{values:{company_name:"Injected",created_by:"another user"},updated_at:null},{values:{company_name:"Missing revision"}}]){
   expect((await PATCH(request(body))).status).toBe(400);
  }
  expect((await db.query("select id from public.aurora_workspace_settings where workspace_id in ($1,$2)",[companyA,companyB])).rows).toEqual([]);
 });
 it("keeps viewer/editor writes forbidden while allowing private reads without inserting defaults",async()=>{
  auth.allowed=false;expect((await GET(request())).status).toBe(401);expect(auth.from).not.toHaveBeenCalled();auth.allowed=true;
  for(const role of ["viewer","editor"]){auth.role=role;expect((await GET(request())).status).toBe(200);expect((await patch({company_name:"Forbidden"},null)).status).toBe(403);}
  expect((await db.query("select id from public.aurora_workspace_settings where workspace_id=$1",[companyA])).rows).toEqual([]);
 });
 it("does not turn a real database SELECT permission failure into empty defaults",async()=>{
  await db.exec("reset role;revoke select on public.aurora_workspace_settings from service_role;set role service_role");
  try{const response=await GET(request());expect(response.status).toBe(500);const body=await response.json();expect(body.settings).toBeUndefined();expect(body.error).toContain("No fue posible");}
  finally{await db.exec("reset role;grant select on public.aurora_workspace_settings to service_role;set role service_role");}
 });
 it("does not report a successful first save when PostgreSQL denies INSERT",async()=>{
  await db.exec("reset role;revoke insert on public.aurora_workspace_settings from service_role;set role service_role");
  try{const response=await patch({company_name:"Not saved"},null);expect(response.status).toBe(500);expect((await response.json()).settings).toBeUndefined();}
  finally{await db.exec("reset role;grant insert on public.aurora_workspace_settings to service_role;set role service_role");}
  expect(await (await GET(request())).json()).toEqual({settings:emptyWorkspace(),updated_at:null});
 });
 it("reports invalid stored configuration instead of silently replacing it with defaults",async()=>{
  await db.query("insert into public.aurora_workspace_settings(workspace_id,data,created_by,updated_by) values($1,$2,'synthetic','synthetic')",[companyA,JSON.stringify({unexpected_field:"Preserve evidence"})]);
  const response=await GET(request());expect(response.status).toBe(500);expect((await response.json()).settings).toBeUndefined();
  expect((await db.query<{data:Row}>("select data from public.aurora_workspace_settings where workspace_id=$1",[companyA])).rows[0].data).toEqual({unexpected_field:"Preserve evidence"});
 });
});
