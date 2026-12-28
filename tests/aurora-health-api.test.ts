import { beforeEach,describe,expect,it,vi } from "vitest";
import { NextRequest } from "next/server";
const mocks=vi.hoisted(()=>({role:"viewer",authorized:true,from:vi.fn(),tables:[] as string[],errors:[] as string[],completeStarted:"",completeMissing:false}));
vi.mock("@/lib/aurora/access",()=>({AURORA_SESSION_COOKIE:"aurora-session",verifyAuroraSession:async()=>mocks.authorized?{email:"synthetic@example.invalid",name:"Prueba",role:mocks.role,workspace_id:"90000000-0000-4000-8000-000000000001",account_id:"90000000-0000-4000-8000-000000000002"}:null}));
vi.mock("@/lib/rate-limit",()=>({checkRateLimit:()=>({allowed:true})}));
vi.mock("@/lib/supabase-server",()=>({getSupabaseAdmin:()=>({from:mocks.from})}));
import {GET} from "../app/api/aurora/health/route";
const request=()=>new NextRequest("https://aurora.jjcrm27.com/api/aurora/health");
beforeEach(()=>{
 mocks.role="viewer";mocks.authorized=true;mocks.tables=[];mocks.errors=[];mocks.completeStarted=new Date().toISOString();mocks.completeMissing=false;
 mocks.from.mockImplementation((table:string)=>{
  mocks.tables.push(table);
  let kind=table==="aurora_backup_runs"?"latest":table==="legal_refresh_runs"?"refresh":table;
  const result=()=>Promise.resolve({error:mocks.errors.includes(kind)?{code:"synthetic_failure"}:null,count:table==="legal_documents"?197:233,data:mocks.errors.includes(kind)||(kind==="complete"&&mocks.completeMissing)?null:table==="aurora_backup_runs"?{status:"complete",started_at:kind==="complete"?mocks.completeStarted:new Date().toISOString(),completed_at:new Date().toISOString(),verified_count:200,item_count:200,table_count:40,file_count:160,restore_verified_at:null}:null});
  const query={select:()=>query,eq:(column:string,value:unknown)=>{if(table==="aurora_backup_runs"&&column==="status"&&value==="complete")kind="complete";if(table==="legal_refresh_runs"&&column==="trigger"&&value==="schedule")kind="scheduled";return query;},neq:()=>query,in:()=>query,not:()=>{kind="restored";return query;},order:()=>query,limit:()=>query,maybeSingle:result,then:(resolve:(value:unknown)=>unknown)=>result().then(resolve)};return query;
 });
});
describe("private operational health",()=>{
 it("requires a session before accessing any metrics",async()=>{mocks.authorized=false;expect((await GET(request())).status).toBe(401);expect(mocks.tables).toEqual([]);});
 it("does not query or expose global backup metadata to viewer/editor",async()=>{
  for(const role of ["viewer","editor"]){mocks.role=role;const response=await GET(new NextRequest("https://aurora.jjcrm27.com/api/aurora/health?workspace_id=foreign"));const body=await response.json();expect(body.backup).toBeUndefined();expect(body.library.scheduled_observed).toBe(false);expect(response.headers.get("Cache-Control")).toBe("private, no-store");}
  expect(mocks.tables).not.toContain("aurora_backup_runs");
 });
 it("gives admins bounded status metrics without storage paths or records",async()=>{mocks.role="admin";const response=await GET(request());const body=await response.json();expect(body.backup).toMatchObject({expected_items:200,verified_items:200,status:"ok",snapshot_at:mocks.completeStarted});expect(JSON.stringify(body)).not.toMatch(/storage_path|password|candidate|manifest_path/);});
 it("does not refresh an old snapshot merely because copying finished today",async()=>{
  mocks.role="admin";mocks.completeStarted=new Date(Date.now()-72*3600000).toISOString();
  const body=await(await GET(request())).json();
  expect(body.backup.status).toBe("attention");expect(body.backup.snapshot_at).toBe(mocks.completeStarted);
  expect(Date.now()-Date.parse(body.backup.last_completed)).toBeLessThan(5000);
 });
 it("keeps a missing complete cut pending",async()=>{mocks.role="admin";mocks.completeMissing=true;const body=await(await GET(request())).json();expect(body.backup).toMatchObject({status:"pending",snapshot_at:null,last_completed:null});});
 it.each(["refresh","scheduled"])("makes a failed %s query visible instead of treating it as absent evidence",async kind=>{
  mocks.errors=[kind];const body=await(await GET(request())).json();expect(body.library.status).toBe("error");expect(body.library.scheduled_observed).toBe(false);
  if(kind==="scheduled")expect(body.library.scheduled_status).toBe("error");
 });
 it.each(["latest","complete","restored"])("makes a failed %s backup query visible",async kind=>{
  mocks.role="admin";mocks.errors=[kind];const body=await(await GET(request())).json();expect(body.backup.status).toBe("error");
  if(kind==="restored")expect(body.backup).toMatchObject({restore_status:"error",restore_verified_at:null});
 });
});
