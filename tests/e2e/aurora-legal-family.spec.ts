import {createHash} from "node:crypto";
import {test,expect,type Page} from "@playwright/test";
import {api,evidence,execution,login,navigate,noHorizontalOverflow,prepare} from "./aurora-ui-helpers";

const FAMILY="family:mx-hid-trabajadores-servicio-decreto-45-1987";
const SOURCES=[
 "https://transparenciadocs.hidalgo.gob.mx/dependencias/salud/articulo69/fracc1/2do-t-22-fraccion01/15-LTSGEMOD.pdf",
 "https://www.aseh.gob.mx/consulta/leyes/33",
].sort();
type Document={id:string;title:string;source_url:string;content_hash:string;review_status:string;family_key:string;family_count:number;media_type:string};
type Versions={document:Document;items:Document[];total:number;grouping:string};
type Part={kind:"same"|"added"|"removed";text:string};
type Comparison={left:Document;right:Document;parts:Part[];block:number;blocks:number;note:string};
const hash=(text:string)=>createHash("sha256").update(text).digest("hex");
const identity=(document:Document)=>({id:document.id,source_url:document.source_url,content_hash:document.content_hash,review_status:document.review_status});
const summary=(body:Comparison)=>({block:body.block,blocks:body.blocks,parts:body.parts.length,
 added:body.parts.filter(part=>part.kind==="added").length,removed:body.parts.filter(part=>part.kind==="removed").length,
 changed:body.parts.flatMap((part,index)=>part.kind==="same"?[]:[{part:index,kind:part.kind,characters:part.text.length,sha256:hash(part.text)}]).slice(0,20),
 left_text_sha256:hash(body.parts.filter(part=>part.kind!=="added").map(part=>part.text).join("")),
 right_text_sha256:hash(body.parts.filter(part=>part.kind!=="removed").map(part=>part.text).join(""))});

async function renderedComparison(page:Page,body:Comparison,showChanged:boolean){
 const view=page.locator('pre[aria-label="Comparación literal entre versiones"]');
 await expect(view).toBeVisible();
 await expect.poll(()=>view.locator(":scope > span").allTextContents()).toEqual(body.parts.map(part=>part.text));
 await expect(page.getByText(body.note,{exact:true})).toBeVisible();
 await expect(page.getByText("Fragmento "+(body.block+1)+" de "+body.blocks,{exact:true})).toBeVisible();
 if(showChanged)for(const kind of ["added","removed"] as const){
  const index=body.parts.findIndex(part=>part.kind===kind&&part.text.trim().length>0);
  expect(index,"The real Hidalgo pair must contain visible "+kind+" text in its first fragment").toBeGreaterThanOrEqual(0);
  const changed=view.locator(":scope > span").nth(index);
  await changed.scrollIntoViewIfNeeded();await expect(changed).toBeInViewport();
  const style=await changed.evaluate(element=>({background:getComputedStyle(element).backgroundColor,decoration:getComputedStyle(element).textDecorationLine}));
  expect(style.background,"Changed text should have a visible background").not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
  if(kind==="removed")expect(style.decoration).toContain("line-through");
 }
 await noHorizontalOverflow(page,"familia documental y comparación literal");
}

test.describe("Aurora real archived documentary family",()=>{
 test.setTimeout(240_000);
 test("Hidalgo: dos fuentes oficiales, cambios literales y navegación de fragmentos",async({page},testInfo)=>{
  test.skip(execution().mode!=="qa","El fixture local no contiene el par real de Hidalgo. No se inventa una norma ni una segunda versión para aprobar esta prueba.");
  const run=await prepare(page,testInfo),checks:ReturnType<typeof summary>[]=[];
  await login(page);await run.settle();await navigate(page,"library");await run.settle();
  await page.getByRole("button",{name:"Archivo, NOM y autoridades",exact:true}).click();await run.settle();
  const catalogRead=page.waitForResponse(response=>{
   const url=new URL(response.url());return url.pathname==="/api/aurora/legal"&&url.searchParams.get("mode")==="documents"&&url.searchParams.get("jurisdiction")==="MX-HID";
  });
  await page.getByLabel("Ámbito del archivo",{exact:true}).selectOption("HID");
  const catalogResponse=await catalogRead;expect(catalogResponse.status()).toBe(200);
  const catalog=(await catalogResponse.json()).items as Document[];
  const target=catalog.find(document=>document.family_key===FAMILY&&document.family_count>1&&document.media_type==="application/pdf");
  expect(target,"The explicitly associated real Hidalgo family must be published before this QA journey").toBeTruthy();
  await run.settle();
  const card=page.locator("article.aur-law-card").filter({has:page.locator('a[href="/api/aurora/legal/download?kind=document&id='+target!.id+'"]')});
  await expect(card).toBeVisible();await expect(card).toContainText(target!.family_count+" versión(es) en la familia documental");
  await card.getByRole("button",{name:"Abrir documento",exact:true}).click();await run.settle();
  const versionRead=page.waitForResponse(response=>{
   const url=new URL(response.url());return url.pathname==="/api/aurora/legal/workbench"&&url.searchParams.get("mode")==="versions"&&url.searchParams.get("id")===target!.id;
  });
  await page.getByRole("button",{name:"Versiones",exact:true}).click();
  const versionResponse=await versionRead;expect(versionResponse.status()).toBe(200);
  const versions=await versionResponse.json() as Versions;await run.settle();
  expect(versions.document.family_key).toBe(FAMILY);expect(versions.total).toBe(target!.family_count);
  expect(versions.items.length).toBeGreaterThanOrEqual(2);expect(versions.items.every(document=>document.family_key===FAMILY)).toBe(true);
  expect([...new Set(versions.items.map(document=>document.source_url))].sort()).toEqual(SOURCES);
  await expect(page.getByText(versions.grouping,{exact:true})).toBeVisible();
  const sourceLinks=page.getByRole("link",{name:"Fuente oficial de esta versión",exact:true});
  await expect(sourceLinks).toHaveCount(versions.items.length);
  expect([...new Set(await sourceLinks.evaluateAll(links=>links.map(link=>(link as HTMLAnchorElement).href)))].sort()).toEqual(SOURCES);
  const other=versions.items.find(document=>document.source_url!==target!.source_url);
  expect(other,"Compare originals from the two different official URLs").toBeTruthy();
  await page.getByLabel(/^Versión base/).selectOption(other!.id);
  const comparisonRead=(block:number)=>page.waitForResponse(response=>{
   const url=new URL(response.url());return url.pathname==="/api/aurora/legal/workbench"&&url.searchParams.get("mode")==="compare"&&url.searchParams.get("id")===other!.id&&url.searchParams.get("other")===target!.id&&Number(url.searchParams.get("block"))===block;
  });
  const firstRead=comparisonRead(0);await page.getByRole("button",{name:"Comparar con esta versión",exact:true}).click();
  const firstResponse=await firstRead;expect(firstResponse.status()).toBe(200);
  const first=await firstResponse.json() as Comparison;await run.settle();
  expect(first.left).toMatchObject({id:other!.id,source_url:other!.source_url,content_hash:other!.content_hash});
  expect(first.right).toMatchObject({id:target!.id,source_url:target!.source_url,content_hash:target!.content_hash});
  await renderedComparison(page,first,true);checks.push(summary(first));
  await evidence(page,testInfo,testInfo.project.name+"-hidalgo-literal-changes");
  if(first.blocks>1){
   const secondRead=comparisonRead(1);await page.getByRole("button",{name:"Fragmento siguiente",exact:true}).click();
   const secondResponse=await secondRead;expect(secondResponse.status()).toBe(200);
   const second=await secondResponse.json() as Comparison;await run.settle();
   expect(second.block).toBe(1);expect(second.blocks).toBe(first.blocks);
   await renderedComparison(page,second,false);checks.push(summary(second));
   await expect(page.getByRole("button",{name:"Fragmento anterior",exact:true})).toBeEnabled();
   await evidence(page,testInfo,testInfo.project.name+"-hidalgo-second-fragment");
  }else testInfo.annotations.push({type:"coverage-limit",description:"This selected archived pair has one comparison block; second-block navigation could not be exercised."});
  for(const before of [target!,other!]){
   const current=await api<{document:Document}>(page,"/api/aurora/legal?mode=document&id="+before.id);
   expect(current.status).toBe(200);expect(identity(current.body.document),"Read-only comparison must preserve original provenance, hash and review").toEqual(identity(before));
  }
  await testInfo.attach("real-hidalgo-family-comparison.json",{body:Buffer.from(JSON.stringify({
   scope:"real authenticated QA browser; existing official originals; literal comparison only",
   mode:run.config.mode,viewport:{name:testInfo.project.name,...(page.viewportSize()||{width:0,height:0})},physical_device:false,
   family_key:FAMILY,family_count:versions.total,documents:[target!,other!].map(identity),
   official_source_links_verified:true,rendered_parts_match_api:true,original_metadata_unchanged:true,fragments:checks,
   limitation:"Documentary association and literal changes do not certify legal validity or a legal reform.",
  },null,2)),contentType:"application/json"});
  await run.verify();
 });
});
