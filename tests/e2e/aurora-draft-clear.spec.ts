import {test,expect,type Page,type TestInfo} from "@playwright/test";
import {api,evidence,execution,login,navigate,prepare,syntheticRun} from "./aurora-ui-helpers";
import type {AuroraFixtureOptions} from "./aurora-fixture";
import type {PrivateDraft} from "../../src/lib/aurora/drafts";

async function openRecoverableDraft(page:Page,testInfo:TestInfo,options:AuroraFixtureOptions){
 const run=await prepare(page,testInfo,options),tag=syntheticRun(testInfo),original=tag+" Original";
 await login(page);await run.settle();await navigate(page,"candidates");await run.settle();
 const trigger=page.getByRole("button",{name:"Nuevo candidato",exact:true});
 await trigger.click();const dialog=page.getByRole("dialog",{name:"Nuevo candidato",exact:true});
 await dialog.getByLabel(/^Nombre completo/).fill(original);
 await dialog.getByLabel("Fuente del candidato",{exact:true}).fill(tag);
 await expect(dialog.getByText(/Borrador privado guardado en el servidor/)).toBeVisible({timeout:20000});
 const saved=await api<{item:PrivateDraft}>(page,"/api/aurora/drafts?resource=candidates");
 expect(saved.status).toBe(200);expect(saved.body.item.payload.full_name).toBe(original);
 await Promise.all([page.waitForEvent("dialog").then(prompt=>prompt.accept()),dialog.getByRole("button",{name:"Cerrar",exact:true}).click()]);
 await expect(dialog).not.toBeVisible();await trigger.click();
 await expect(dialog.getByText(/Hay un borrador privado de /)).toBeVisible();
 return {run,tag,original,dialog,saved:saved.body.item};
}

test.describe("Private draft discard interruption — local fixtures only",()=>{
 test.setTimeout(120000);
 test("failed discard permits recovery, editing and another server save",async({page},testInfo)=>{
  test.skip(execution().mode!=="fixture","Faults are injected only into explicit loopback fixtures.");
  const {run,tag,original,dialog,saved}=await openRecoverableDraft(page,testInfo,{failFirstDraftClear:true});
  const readback=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/aurora/drafts"&&response.request().method()==="GET");
  await dialog.getByRole("button",{name:"Descartar borrador",exact:true}).click();
  expect((await readback).status()).toBe(200);
  await expect(dialog.getByRole("status").filter({hasText:/Failed to fetch|NetworkError|Load failed/})).toBeVisible();
  expect(run.fixture?.faults.draftClearsRejected).toBe(1);
  await expect(dialog.getByText(/Hay un borrador privado de /)).toBeVisible();
  await dialog.getByRole("button",{name:"Recuperar captura",exact:true}).click();
  await expect(dialog.getByLabel(/^Nombre completo/)).toHaveValue(original);
  const changed=tag+" Después de interrupción";
  await dialog.getByLabel(/^Nombre completo/).fill(changed);
  await expect(dialog.getByText(/Borrador privado guardado en el servidor/)).toBeVisible({timeout:20000});
  const actual=await api<{item:PrivateDraft}>(page,"/api/aurora/drafts?resource=candidates");
  expect(actual.status).toBe(200);expect(actual.body.item.revision).toBe(saved.revision+1);
  expect(actual.body.item.cleared_at).toBeNull();expect(actual.body.item.payload.full_name).toBe(changed);
  expect(actual.body.item.request_id).toBe(saved.request_id);
  await evidence(page,testInfo,testInfo.project.name+"-draft-after-failed-discard");await run.verify();
 });
 test("lost clear response is confirmed without restoring the discarded payload",async({page},testInfo)=>{
  test.skip(execution().mode!=="fixture","Faults are injected only into explicit loopback fixtures.");
  const {run,tag,dialog,saved}=await openRecoverableDraft(page,testInfo,{dropFirstDraftClearResponse:true});
  const readback=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/aurora/drafts"&&response.request().method()==="GET");
  await dialog.getByRole("button",{name:"Descartar borrador",exact:true}).click();
  expect((await readback).status()).toBe(200);
  await expect(dialog.getByText("Borrador anterior descartado. La captura actual se conserva.",{exact:true})).toBeVisible();
  await expect(dialog.getByText(/Hay un borrador privado de /)).not.toBeVisible();
  expect(run.fixture?.faults.draftClearResponsesDropped).toBe(1);
  // Observe a complete autosave debounce window; an immediate read alone
  // would miss a discarded payload being silently recreated by a timer.
  await page.waitForTimeout(2000);
  const cleared=await api<{item:PrivateDraft}>(page,"/api/aurora/drafts?resource=candidates");
  expect(cleared.status).toBe(200);expect(cleared.body.item.revision).toBe(saved.revision+1);
  expect(cleared.body.item.cleared_at).toBeTruthy();expect(cleared.body.item.payload).toEqual({});
  const next=tag+" Captura nueva";
  await dialog.getByLabel(/^Nombre completo/).fill(next);
  await dialog.getByLabel("Fuente del candidato",{exact:true}).fill(tag);
  await expect(dialog.getByText(/Borrador privado guardado en el servidor/)).toBeVisible({timeout:20000});
  const actual=await api<{item:PrivateDraft}>(page,"/api/aurora/drafts?resource=candidates");
  expect(actual.status).toBe(200);expect(actual.body.item.revision).toBe(saved.revision+2);
  expect(actual.body.item.cleared_at).toBeNull();expect(actual.body.item.payload.full_name).toBe(next);
  expect(actual.body.item.request_id).not.toBe(saved.request_id);
  await evidence(page,testInfo,testInfo.project.name+"-draft-after-confirmed-discard");await run.verify();
 });
});
