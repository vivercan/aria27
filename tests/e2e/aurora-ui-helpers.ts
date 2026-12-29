import {readFileSync,statSync} from "node:fs";
import {expect,type Page,type TestInfo,type Request} from "@playwright/test";
import {fixtureCredentials,installAuroraFixture,type AuroraFixtureOptions} from "./aurora-fixture";
import {fields} from "../../src/lib/aurora/fields";
export type E2EMode="fixture"|"qa";
type TemporaryQaConfig={auth_mode:string;base_url:string;expires_at:string;users:{admin:{username:string;session_token:string;id:string;workspace_id:string}}};
function temporaryQa(){
 const path=process.env.AURORA_E2E_SESSION_FILE;if(!path)return null;
 if(process.env.AURORA_E2E_MODE!=="qa"||(statSync(path).mode&0o077)!==0)throw new Error("Temporary QA session requires QA mode and a private file");
 const value=JSON.parse(readFileSync(path,"utf8")) as TemporaryQaConfig;
 const remaining=Date.parse(value.expires_at)-Date.now();
 if(value.auth_mode!=="temporary_sessions"||value.base_url!=="https://aurora.jjcrm27.com"||!Number.isFinite(remaining)||remaining<=0||remaining>1800000||!/^qa50_[a-z0-9._-]+$/i.test(value.users.admin.username)||!/^[a-f0-9]{64}$/.test(value.users.admin.session_token))throw new Error("Invalid or expired temporary QA configuration");
 return value;
}
export function execution(){
 const mode=process.env.AURORA_E2E_MODE;if(mode!=="fixture"&&mode!=="qa")throw new Error("Set AURORA_E2E_MODE=fixture (local simulated APIs) or qa (dedicated synthetic workspace). No implicit production mode.");
 const base=new URL(process.env.AURORA_E2E_URL||"http://127.0.0.1:3100");
 if(base.username||base.password)throw new Error("Do not embed credentials in the QA URL");
 const local=["localhost","127.0.0.1","[::1]"].includes(base.hostname);
 if(mode==="fixture"&&(!local||base.protocol!=="http:"))throw new Error("Fixture requires local HTTP loopback.");
 if(mode==="qa"&&!local&&base.protocol!=="https:")throw new Error("QA requires HTTPS outside loopback.");
 const temporary=mode==="qa"?temporaryQa():null;
 if(temporary&&base.origin!==temporary.base_url)throw new Error("Temporary sessions cannot be sent to another origin");
 const username=mode==="fixture"?fixtureCredentials.username:temporary?.users.admin.username||process.env.AURORA_E2E_USERNAME||"";
 const password=mode==="fixture"?fixtureCredentials.password:process.env.AURORA_E2E_PASSWORD||"";
 if(mode==="qa"&&(!/^qa50_[a-z0-9._-]+$/i.test(username)||(!password&&!temporary)))throw new Error("QA requires a qa50_* synthetic username and AURORA_E2E_PASSWORD.");
 return {mode:mode as E2EMode,origin:base.origin,url:new URL("/aurora-rh",base).href,username,password,sessionOnly:!!temporary,temporary};
}
export type Row=Record<string,unknown>;
export async function api<T>(page:Page,path:string,method="GET",body?:unknown):Promise<{status:number;body:T}>{
 if(!path.startsWith("/api/aurora/"))throw new Error("QA API calls are restricted to Aurora on the current origin");
 return page.evaluate(async({path,method,body})=>{const r=await fetch(path,{method,credentials:"same-origin",cache:"no-store",headers:body===undefined?undefined:{"content-type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json()};},{path,method,body});
}
let nextQaGet=0;
export async function prepare(page:Page,testInfo:TestInfo,fixtureOptions:AuroraFixtureOptions={}){
 const config=execution(),pending=new Set<Request>(),errors:string[]=[],apiErrors:string[]=[];
 if(config.mode!=="fixture"&&Object.keys(fixtureOptions).length)throw new Error("Fault injection is restricted to explicit local fixture mode; never QA APIs.");
 const fixture=config.mode==="fixture"?await installAuroraFixture(page,config.origin,fixtureOptions):null;
 if(config.mode==="qa")await page.route("**/api/aurora/**",async route=>{
  // Pace live QA reads below the existing 120/min account limit. Responses remain real.
  if(route.request().method()==="GET"){const wait=Math.max(0,nextQaGet-Date.now());nextQaGet=Math.max(Date.now(),nextQaGet)+800;if(wait)await new Promise(resolve=>setTimeout(resolve,wait));}
  await route.continue();
 });
 page.on("pageerror",error=>errors.push(error.message));
 page.on("request",request=>{if(new URL(request.url()).origin===config.origin&&request.url().includes("/api/"))pending.add(request);});
 page.on("requestfinished",request=>pending.delete(request));page.on("requestfailed",request=>pending.delete(request));
 page.on("response",response=>{const path=new URL(response.url()).pathname;if(path.startsWith("/api/")&&response.status()>=400&&!(path==="/api/aurora/session"&&response.status()===401))apiErrors.push(`${response.status()} ${path}`);});
 testInfo.annotations.push({type:"authentication-scope",description:config.sessionOnly?"SERVER-PROVISIONED TEMPORARY SESSION — password login not exercised":"PASSWORD LOGIN"});
 testInfo.annotations.push({type:"evidence-scope",description:config.mode==="fixture"?"LOCAL FIXTURE UI — intercepted synthetic APIs; not production E2E or physical hardware":"REAL QA WORKSPACE — qa50_* synthetic account; simulated viewport, not physical hardware"});
 const settle=async()=>{await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));await expect.poll(()=>pending.size,{timeout:30000,message:"Aurora API requests should settle"}).toBe(0);};
 return {config,fixture,settle,async verify(){await settle();await noApplicationAlerts(page);expect(fixture?.unexpected||[],"Every fixture route must be explicit").toEqual([]);expect(errors,"Uncaught browser errors").toEqual([]);expect(apiErrors,"Unexpected API errors").toEqual([]);}};
}
export async function noApplicationAlerts(page:Page){
 // Next uses this exact shadow-root node to announce route titles to screen readers.
 // It is not an application error. Do not exempt any other alert, including empty ones.
 await expect.poll(()=>page.getByRole("alert",{includeHidden:true}).evaluateAll(nodes=>nodes.filter(node=>{
  const root=node.getRootNode();
  return !(node.id==="__next-route-announcer__"&&root instanceof ShadowRoot&&root.host.localName==="next-route-announcer");
 }).map(node=>({id:node.id,text:(node.textContent||"").slice(0,400)}))),{message:"Aurora should not contain application error alerts"}).toEqual([]);
}
export async function login(page:Page){
 const config=execution();
 if(config.temporary){
  await page.context().addCookies([{name:"__Host-aurora_session",value:config.temporary.users.admin.session_token,url:config.origin,httpOnly:true,secure:true,sameSite:"Strict"}]);
  await page.goto(config.url);
 }else{
  await page.goto(config.url);await expect(page.getByLabel("Usuario",{exact:true})).toBeVisible();
  await page.getByLabel("Usuario",{exact:true}).fill(config.username);await page.getByPlaceholder("Tu contraseña",{exact:true}).fill(config.password);
  await page.getByRole("button",{name:"Entrar a Aurora",exact:true}).click();
 }
 await expect(page.getByLabel("Secciones",{exact:true})).toBeAttached();await expect(page.getByRole("main").getByRole("heading",{level:1})).toBeVisible();
 if(config.mode==="qa"){
  const result=await api<{workspace_id:string;workspaces:{id:string;name:string}[]}>(page,"/api/aurora/accounts");
  expect(result.status,"QA must use a synthetic administrator account").toBe(200);
  if(config.temporary){
   expect(result.body.workspace_id,"Server must confirm the exact provisioned QA workspace").toBe(config.temporary.users.admin.workspace_id);
   const session=await api<{user:{email:string;role:string;individual:boolean}}>(page,"/api/aurora/session");
   expect(session.status).toBe(200);expect(session.body.user).toMatchObject({email:config.username,role:"admin",individual:true});
  }
  expect(result.body.workspaces.find(w=>w.id===result.body.workspace_id)?.name,"Refuse writes outside the dedicated synthetic workspace").toMatch(/^QA AURORA 50(?: |$)/);
 }
}
export async function sections(page:Page){return page.getByLabel("Secciones",{exact:true}).locator("option").evaluateAll(options=>options.map(option=>({id:(option as HTMLOptionElement).value,label:option.textContent||""})));}
export async function navigate(page:Page,id:string){
 const options=await sections(page),section=options.find(o=>o.id===id);if(!section)throw new Error("Section is not available to this account: "+id);
 const mobile=page.getByLabel("Secciones",{exact:true});if(await mobile.isVisible())await mobile.selectOption(id);
 else if(id==="home")await page.locator("aside").getByRole("button",{name:"Inicio",exact:true}).click();
 else await page.getByRole("navigation",{name:"Navegación principal",exact:true}).getByRole("button",{name:section.label,exact:true}).click();
 await expect(mobile).toHaveValue(id);
}
export async function noHorizontalOverflow(page:Page,label:string){
 const size=await page.evaluate(()=>{const width=document.documentElement.clientWidth;return {width,scroll:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),offenders:[...document.querySelectorAll("main *,header *,dialog *")].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&(r.right>width+2||r.left< -2);}).slice(0,8).map(e=>({tag:e.tagName,className:e.className,text:e.textContent?.slice(0,60)}))};});
 expect(size.scroll,`${label}: document overflow; candidates ${JSON.stringify(size.offenders)}`).toBeLessThanOrEqual(size.width+2);
}
export async function evidence(page:Page,testInfo:TestInfo,name:string){const mode=execution().mode;await testInfo.attach(`${mode}-${name}.png`,{body:await page.screenshot({fullPage:true,animations:"disabled"}),contentType:"image/png"});}
export function syntheticRun(testInfo:TestInfo){return `AURORA QA E2E ${testInfo.workerIndex}-${Date.now()}-${Math.random().toString(16).slice(2,7)}`;}
export async function archiveOwnCandidate(page:Page,id:string,tag:string){
 const current=await api<{item:Row}>(page,"/api/aurora/candidates?id="+id);expect(current.status).toBe(200);expect(current.body.item.source,"Only this run's synthetic candidate may be archived").toBe(tag);expect(String(current.body.item.full_name)).toContain(tag);
 const values=Object.fromEntries(fields.candidates.map(f=>[f.key,current.body.item[f.key]]));values.stage="archivado";
 const response=await api(page,"/api/aurora/candidates/"+id,"PATCH",{values,updated_at:current.body.item.updated_at});expect(response.status,"Archive only own synthetic candidate; no deletion").toBe(200);
}
export async function cancelOwnAgenda(page:Page,item:Row,tag:string){
 expect(item.notes,"Only this run's synthetic appointment may be cancelled").toBe(tag);
 const keys=["title","kind","starts_at","ends_at","candidate_id","vacancy_id","assigned_account_id","notes"];
 const values={...Object.fromEntries(keys.map(key=>[key,item[key]??null])),status:"cancelado"};
 const response=await api(page,"/api/aurora/operations","POST",{action:"agenda",id:item.id,updated_at:item.updated_at,values});expect(response.status,"Cancel own appointment; no deletion").toBe(200);
}
