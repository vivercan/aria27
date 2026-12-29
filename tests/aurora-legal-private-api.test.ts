import {beforeEach,describe,expect,it,vi} from "vitest";
import {NextRequest} from "next/server";
const mocks=vi.hoisted(()=>({authorized:true,workspace:"90000000-0000-4000-8000-000000000001",account:"80000000-0000-4000-8000-000000000001" as string|null,role:"editor",from:vi.fn(),rpc:vi.fn()}));
vi.mock("@/lib/aurora/server",()=>({requireAurora:async()=>mocks.authorized?{ok:true,email:"Synthetic",name:"Synthetic",role:mocks.role,workspace_id:mocks.workspace,account_id:mocks.account}:{ok:false,res:Response.json({error:"login"},{status:401})},json:(b:unknown,status=200)=>Response.json(b,{status,headers:{"Cache-Control":"private, no-store"}}),dbError:()=>Response.json({error:"db"},{status:500})}));
vi.mock("@/lib/supabase-server",()=>({getSupabaseAdmin:()=>({from:mocks.from,rpc:mocks.rpc})}));
import {GET as favorites,POST as favorite} from "../app/api/aurora/legal/favorites/route";
import {POST as review} from "../app/api/aurora/legal/reviews/route";
import {POST as bundle} from "../app/api/aurora/legal/bundle/route";
import {GET as workbench} from "../app/api/aurora/legal/workbench/route";
import {permittedAuroraRequest} from "@/lib/aurora/scope";
type Row=Record<string,unknown>;
type Result={data:Row[]|Row|null;count:number;error:null};
const tables:Record<string,Row[]>={};
class Query {
 filters:((r:Row)=>boolean)[]=[];operation="read";values:Row={};start=0;end=1000;single=false;
 constructor(readonly table:string){}
 select(){return this;}eq(k:string,v:unknown){this.filters.push(r=>r[k]===v);return this;}
 in(k:string,v:unknown[]){this.filters.push(r=>v.includes(r[k]));return this;}order(){return this;}range(start:number,end:number){this.start=start;this.end=end;return this;}limit(n:number){this.end=n-1;return this;}
 insert(value:Row){this.operation="insert";this.values=value;return this;}update(value:Row){this.operation="update";this.values=value;return this;}delete(){this.operation="delete";return this;}maybeSingle(){this.single=true;return this;}
 async result():Promise<Result>{const all=tables[this.table]||[],matched=all.filter(r=>this.filters.every(f=>f(r)));let selected=matched;
  if(this.operation==="insert"){selected=[{...this.values}];tables[this.table]=[...all,...selected];}
  if(this.operation==="update")matched.forEach(r=>Object.assign(r,this.values));
  if(this.operation==="delete")tables[this.table]=all.filter(r=>!matched.includes(r));
  const count=selected.length;selected=selected.slice(this.start,this.end+1);return {data:this.single?selected[0]||null:selected,count,error:null};
 }
 then(resolve:(result:Result)=>unknown,reject?:(reason:unknown)=>unknown){return this.result().then(resolve,reject);}
}
const doc="10000000-0000-4000-8000-000000000001",otherDoc="10000000-0000-4000-8000-000000000002",workspaceB="90000000-0000-4000-8000-000000000002",accountB="80000000-0000-4000-8000-000000000002";
const req=(path:string,body?:unknown)=>new NextRequest("https://aurora.jjcrm27.com/api/aurora/legal/"+path,body===undefined?undefined:{method:"POST",body:JSON.stringify(body)});
beforeEach(()=>{vi.clearAllMocks();mocks.authorized=true;mocks.role="editor";mocks.account="80000000-0000-4000-8000-000000000001";for(const key of Object.keys(tables))delete tables[key];mocks.from.mockImplementation((table:string)=>new Query(table));
 const row={id:doc,title:"SYNTHETIC",source_url:"https://example.gob.mx/test.pdf",content_hash:"a".repeat(64),storage_path:"legal-raw/originals/aa/"+"a".repeat(64)+".pdf",review_status:"revisado_abogado",full_text:"texto sintético",fetched_at:"2026-01-01",family_key:"source:https://example.gob.mx/test.pdf",family_title:null,family_count:1};tables.legal_documents=[row];tables.legal_document_catalog=[row];tables.aurora_accounts=[{id:mocks.account,workspace_id:mocks.workspace,name:"Own",active:true},{id:accountB,workspace_id:workspaceB,name:"Other",active:true}];
 tables.aurora_legal_favorites=[{workspace_id:mocks.workspace,principal_key:mocks.account,document_id:doc},{workspace_id:mocks.workspace,principal_key:accountB,document_id:doc},{workspace_id:workspaceB,principal_key:mocks.account,document_id:doc}];
 tables.aurora_legal_reviews=[{workspace_id:mocks.workspace,document_id:doc,responsible:"Own",status:"pendiente",updated_at:"2026-01-01T00:00:00.000Z"},{workspace_id:workspaceB,document_id:doc,responsible:"Other",status:"pendiente",updated_at:"2026-01-01T00:00:00.000Z"}];
});
describe("Biblioteca privada por cuenta y empresa",()=>{
 it("no consulta tablas ni exporta sin autenticación",async()=>{mocks.authorized=false;for(const call of [()=>favorites(req("favorites")),()=>favorite(req("favorites",{document_id:doc,favorite:true})),()=>review(req("reviews",{})),()=>bundle(req("bundle",{ids:[doc]})),()=>workbench(req("workbench?mode=bootstrap")),()=>workbench(req("workbench?mode=versions&id="+doc)),()=>workbench(req("workbench?mode=compare&id="+doc+"&other="+otherDoc))])expect((await call()).status).toBe(401);expect(mocks.from).not.toHaveBeenCalled();});
 it("la cuenta viewer puede guardar preferencias y exportar, pero no asignar revisiones",async()=>{expect(permittedAuroraRequest("viewer","POST","/api/aurora/legal/favorites",true)).toBe(true);expect(permittedAuroraRequest("viewer","POST","/api/aurora/legal/bundle",true)).toBe(true);expect(permittedAuroraRequest("viewer","POST","/api/aurora/legal/reviews",true)).toBe(false);mocks.role="viewer";expect((await review(req("reviews",{}))).status).toBe(403);expect(mocks.from).not.toHaveBeenCalled();});
 it("lee y elimina favoritos propios, preservando los de otra cuenta o empresa",async()=>{expect((await (await favorites(req("favorites"))).json()).total).toBe(1);expect((await favorite(req("favorites",{document_id:doc,favorite:false}))).status).toBe(200);expect(tables.aurora_legal_favorites).toHaveLength(2);expect(tables.aurora_legal_favorites.every(r=>r.workspace_id!==mocks.workspace||r.principal_key!==mocks.account)).toBe(true);});
 it("ignora reintentos repetidos y rechaza un actor impuesto por el cliente",async()=>{await favorite(req("favorites",{document_id:doc,favorite:true}));expect(tables.aurora_legal_favorites).toHaveLength(3);expect((await favorite(req("favorites",{document_id:doc,favorite:true,principal_key:accountB}))).status).toBe(400);mocks.account=null;await favorite(req("favorites",{document_id:doc,favorite:true}));expect(tables.aurora_legal_favorites.at(-1)).toMatchObject({workspace_id:mocks.workspace,principal_key:"owner"});});
 it("rechaza responsables de otra empresa aunque se conozca su UUID",async()=>{expect((await review(req("reviews",{document_id:doc,assigned_account_id:accountB,responsible:"Other",status:"en_revision"}))).status).toBe(409);expect(tables.aurora_legal_reviews[0].status).toBe("pendiente");});
 it("detecta edición obsoleta y actualiza sólo el seguimiento de la empresa autenticada",async()=>{const body={document_id:doc,responsible:"Own",status:"en_revision",updated_at:"2025-01-01T00:00:00.000Z"};expect((await review(req("reviews",body))).status).toBe(409);body.updated_at="2026-01-01T00:00:00.000Z";expect((await review(req("reviews",body))).status).toBe(200);expect(tables.aurora_legal_reviews[0].status).toBe("en_revision");expect(tables.aurora_legal_reviews[1].status).toBe("pendiente");expect(tables.legal_documents[0].review_status).toBe("revisado_abogado");});
 it("prepara un manifiesto completo con URLs autenticadas sin revelar rutas privadas",async()=>{const r=await bundle(req("bundle",{ids:[doc]}));expect(r.status).toBe(200);expect(r.headers.get("Cache-Control")).toBe("private, no-store");const body=await r.json();expect(body.items[0]).toMatchObject({id:doc,content_hash:"a".repeat(64),download_url:"/api/aurora/legal/download?kind=document&id="+doc});expect(body.items[0].storage_path).toBeUndefined();expect((await bundle(req("bundle",{ids:[doc,otherDoc]}))).status).toBe(404);});
 it("rechaza huellas/rutas incoherentes antes de construir un ZIP",async()=>{tables.legal_documents[0].storage_path="legal-raw/originals/bb/"+"a".repeat(64)+".pdf";expect((await bundle(req("bundle",{ids:[doc]}))).status).toBe(409);expect((await bundle(req("bundle",{ids:[doc,doc]}))).status).toBe(400);});
 it("rechaza títulos iguales de instrumentos distintos antes de leer su texto",async()=>{
  const other={...tables.legal_documents[0],id:otherDoc,source_url:"https://example.gob.mx/other-instrument.pdf",family_key:"source:https://example.gob.mx/other-instrument.pdf"};
  tables.legal_documents.push(other);tables.legal_document_catalog.push(other);
  expect((await workbench(req("workbench?mode=compare&id="+doc+"&other="+otherDoc))).status).toBe(400);
  expect(mocks.from).not.toHaveBeenCalledWith("legal_documents");
 });
 it("compara diferentes URLs asociadas explícitamente y conserva cada original y revisión",async()=>{
  Object.assign(tables.legal_document_catalog[0],{family_key:"family:synthetic-decree-45",family_title:"Synthetic explicit family",family_count:2});
  const other={...tables.legal_documents[0],id:otherDoc,source_url:"https://other.example.gob.mx/archived.pdf",content_hash:"b".repeat(64),full_text:"texto sintético\nnueva línea\n"};
  tables.legal_documents.push(other);tables.legal_document_catalog.push(other);
  const before=structuredClone(tables);
  mocks.role="viewer";
  const listed=await workbench(req("workbench?mode=versions&id="+doc));const versions=await listed.json();
  expect(listed.status).toBe(200);expect(listed.headers.get("Cache-Control")).toBe("private, no-store");
  expect(versions.items.map((r:Row)=>r.id)).toEqual([doc,otherDoc]);expect(versions.total).toBe(2);
  expect(versions.document.family_count).toBe(versions.total);expect(versions.grouping).toContain("Familia documental explícita");
  const response=await workbench(req("workbench?mode=compare&id="+doc+"&other="+otherDoc)),comparison=await response.json();
  expect(response.status).toBe(200);expect(comparison.left.source_url).not.toBe(comparison.right.source_url);
  expect(comparison.parts.filter((p:{kind:string})=>p.kind!=="added").map((p:{text:string})=>p.text).join("")).toBe(tables.legal_documents[0].full_text);
  expect(comparison.parts.filter((p:{kind:string})=>p.kind!=="removed").map((p:{text:string})=>p.text).join("")).toBe(other.full_text);
  expect(tables).toEqual(before);
 });
 it("mantiene el fallback de URL y rechaza una familia ausente",async()=>{
  const other={...tables.legal_documents[0],id:otherDoc,content_hash:"b".repeat(64)};
  tables.legal_documents.push(other);tables.legal_document_catalog.push(other);
  const versions=await (await workbench(req("workbench?mode=versions&id="+doc))).json();
  expect(versions.total).toBe(2);expect(versions.grouping).toContain("misma URL");
  expect((await workbench(req("workbench?mode=compare&id="+doc+"&other="+otherDoc))).status).toBe(200);
  delete tables.legal_document_catalog[0].family_key;
  expect((await workbench(req("workbench?mode=compare&id="+doc+"&other="+otherDoc))).status).toBe(400);
 });
});
