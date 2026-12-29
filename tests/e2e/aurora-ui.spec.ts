import {createHash} from "node:crypto";
import {writeFile} from "node:fs/promises";
import {PDFDocument} from "pdf-lib";
import {unzipSync,strFromU8} from "fflate";
import {test,expect,type Request} from "@playwright/test";
import {discoverCatalogItem,type LegalCatalogPage} from "./aurora-catalog-discovery";
import {api,archiveOwnCandidate,cancelOwnAgenda,evidence,execution,login,navigate,noApplicationAlerts,noHorizontalOverflow,prepare,sections,syntheticRun,type Row} from "./aurora-ui-helpers";

const headings:Record<string,RegExp>={candidates:/^Candidatos$/,sourcing:/Buscar perfiles profesionales externos/,operations:/^Agenda y seguimiento$/,vacancies:/^Vacantes$/,evaluations:/^Evaluaciones$/,people:/^Personas$/,time_entries:/^Jornadas$/,cases:/^Casos$/,biometrics:/Tu presencia cuenta/,documents:/Todo, en su expediente/,templates:/Dale forma al acuerdo/,library:/Encuentra el fundamento/,updates:/Que RH no se quede ayer/,calculator:/Cada hora, explicada/,chat:/Una buena pregunta/,settings:/Tu empresa/};
// Each test reports its explicit environment. These viewport simulations are not physical-device proof.
test.describe("Aurora authenticated UI",()=>{
 test.setTimeout(240000);
 test("login y todas las secciones disponibles, sin errores ni desbordamiento",async({page},testInfo)=>{
  const viewport={name:testInfo.project.name,...(page.viewportSize()||{width:0,height:0})};
  const run=await prepare(page,testInfo);await login(page);await run.settle();
  const available=await sections(page);expect(available.length).toBeGreaterThanOrEqual(16);
  for(const section of available){await test.step(section.label,async()=>{
   await navigate(page,section.id);await run.settle();
   if(section.id==="home")await expect(page.getByRole("main").getByRole("heading",{level:1})).toBeVisible();
   else await expect(page.getByRole("main").getByRole("heading",{name:headings[section.id]}).first()).toBeVisible();
   await noApplicationAlerts(page);await noHorizontalOverflow(page,section.label);await evidence(page,testInfo,viewport.name+"-"+section.id);
  });}
  await testInfo.attach("section-coverage.json",{body:Buffer.from(JSON.stringify({mode:run.config.mode,viewport,physical_device:false,sections:available},null,2)),contentType:"application/json"});
  await navigate(page,"home");await run.settle();await page.locator("summary").filter({hasText:"Salud de Aurora"}).click();await expect(page.getByText("Aplicación",{exact:true})).toBeVisible();
  if(run.config.sessionOnly){testInfo.annotations.push({type:"coverage-limit",description:"This temporary session is reused for the QA suite. Final cleanup performs real logout and verifies 401; password login not exercised."});}else{await navigate(page,"settings");await run.settle();await page.getByRole("main").getByRole("button",{name:"Cerrar sesión",exact:true}).click();await expect(page.getByLabel("Usuario",{exact:true})).toBeVisible();}await run.verify();
 });
 test("candidato sintético: teclado, foco, cambios sin guardar, edición, tablero y agenda",async({page},testInfo)=>{
  const viewport={name:testInfo.project.name,...(page.viewportSize()||{width:0,height:0})};
  const run=await prepare(page,testInfo),tag=syntheticRun(testInfo),name=tag+" Candidato";let candidateId="",appointment:Row|null=null;
  try{
   await login(page);await run.settle();await navigate(page,"candidates");await run.settle();
   const trigger=page.getByRole("button",{name:"Nuevo candidato",exact:true});await trigger.focus();await page.keyboard.press("Enter");
   const dialog=page.getByRole("dialog",{name:"Nuevo candidato",exact:true});await expect(dialog).toBeVisible();await expect(dialog.getByLabel(/^Nombre completo/)).toBeFocused();
   for(let index=0;index<20;index++){await page.keyboard.press("Tab");expect(await dialog.evaluate(element=>element.contains(document.activeElement)),"Focus must remain inside the modal").toBe(true);}
   for(let index=0;index<20;index++){await page.keyboard.press("Shift+Tab");expect(await dialog.evaluate(element=>element.contains(document.activeElement)),"Reverse focus must remain inside the modal").toBe(true);}
   const close=dialog.getByRole("button",{name:"Cerrar",exact:true}),save=dialog.getByRole("button",{name:"Guardar",exact:true});await expect(save).toBeEnabled();
   await close.focus();await page.keyboard.press("Shift+Tab");await expect(save).toBeFocused();await page.keyboard.press("Tab");await expect(close).toBeFocused();
   await dialog.getByLabel(/^Nombre completo/).fill(name);await dialog.getByLabel("Puesto de interés",{exact:true}).fill("Analista E2E");await dialog.getByLabel("Fuente del candidato",{exact:true}).fill(tag);
   await expect(dialog.getByText(/Borrador privado guardado en el servidor/)).toBeVisible({timeout:20000});
   await Promise.all([page.waitForEvent("dialog").then(async prompt=>{try{expect(prompt.type()).toBe("confirm");expect(prompt.message()).toContain("cambios sin guardar");}finally{await prompt.dismiss();}}),page.keyboard.press("Escape")]);
   await expect(dialog).toBeVisible();await expect(dialog.getByLabel(/^Nombre completo/)).toHaveValue(name);await noHorizontalOverflow(page,"modal candidato");await evidence(page,testInfo,viewport.name+"-candidate-dialog");
   await Promise.all([page.waitForEvent("dialog").then(async prompt=>{try{expect(prompt.type()).toBe("confirm");expect(prompt.message()).toContain("cambios sin guardar");}finally{await prompt.accept();}}),close.click()]);
   await expect(dialog).not.toBeVisible();await expect(trigger).toBeFocused();await trigger.click();await expect(dialog).toBeVisible();
   await expect(dialog.getByText(/Hay un borrador privado de /)).toBeVisible();await dialog.getByRole("button",{name:"Recuperar captura",exact:true}).click();
   await expect(dialog.getByLabel(/^Nombre completo/)).toHaveValue(name);await expect(dialog.getByLabel("Puesto de interés",{exact:true})).toHaveValue("Analista E2E");await expect(dialog.getByLabel("Fuente del candidato",{exact:true})).toHaveValue(tag);await evidence(page,testInfo,viewport.name+"-draft-recovered");
   const created=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/aurora/candidates"&&response.request().method()==="POST");
   await dialog.getByRole("button",{name:"Guardar",exact:true}).click();const createResponse=await created;expect(createResponse.status()).toBe(201);candidateId=(await createResponse.json()).item.id;
   await expect(dialog).not.toBeVisible();await expect(trigger).toBeFocused();await run.settle();
   await page.getByRole("button",{name,exact:true}).click();const edit=page.getByRole("dialog",{name,exact:true});await edit.getByLabel(/^Etapa/).selectOption("entrevista");await edit.getByLabel("Seguimiento de entrevista",{exact:true}).fill("Seguimiento sintético: "+tag);
   const updated=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/aurora/candidates/"+candidateId&&response.request().method()==="PATCH");await edit.getByRole("button",{name:"Guardar",exact:true}).click();expect((await updated).status()).toBe(200);await expect(edit).not.toBeVisible();await run.settle();
   await page.getByRole("button",{name:"Ver tablero por etapa y vacante",exact:true}).click();await expect(page.getByRole("heading",{name:"Tablero por etapa",exact:true})).toBeVisible();await run.settle();
   const card=page.locator("article").filter({has:page.getByText(name,{exact:true})});await card.getByRole("button",{name:"Mover / seguimiento",exact:true}).click();
   const follow=page.locator("form").filter({has:page.getByRole("heading",{name:"Seguimiento · "+name,exact:true})});await follow.getByLabel(/^Etapa/).selectOption("evaluacion");
   const tomorrow=await page.evaluate(()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(Date.now()+86400000)));
   await follow.getByLabel("Próximo seguimiento",{exact:true}).fill(tomorrow);await follow.getByRole("button",{name:"Guardar seguimiento",exact:true}).click();await expect(follow).not.toBeVisible();await run.settle();
   const persisted=await api<{item:Row}>(page,"/api/aurora/candidates?id="+candidateId);expect(persisted.status).toBe(200);expect(persisted.body.item.stage).toBe("evaluacion");expect(persisted.body.item.follow_up_on).toBe(tomorrow);
   await navigate(page,"operations");await run.settle();await page.getByRole("button",{name:"Agendar entrevista o evaluación",exact:true}).click();
   const agenda=page.locator("form").filter({has:page.getByRole("heading",{name:"Nueva cita",exact:true})});await agenda.getByLabel("Asunto",{exact:true}).fill(tag+" Entrevista");await agenda.getByLabel("Inicio · Ciudad de México",{exact:true}).fill(tomorrow+"T12:00");await agenda.getByLabel(/^Candidato/).selectOption(candidateId);await agenda.getByLabel("Notas internas",{exact:true}).fill(tag);
   const scheduled=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/aurora/operations"&&response.request().method()==="POST"&&response.request().postDataJSON().action==="agenda");await agenda.getByRole("button",{name:"Guardar cita",exact:true}).click();const scheduledResponse=await scheduled;expect(scheduledResponse.status()).toBe(201);appointment=(await scheduledResponse.json()).item;
   await expect(agenda).not.toBeVisible();const agendaSection=page.locator("section").filter({has:page.getByRole("heading",{name:"Agenda interna",exact:true})});await expect(agendaSection.getByText(tag+" Entrevista",{exact:true})).toBeVisible();await run.settle();
   await agendaSection.locator("li").filter({has:page.getByText(tag+" Entrevista",{exact:true})}).getByRole("button",{name:"Editar",exact:true}).click();
   const agendaEdit=page.locator("form").filter({has:page.getByRole("heading",{name:"Detalle de cita",exact:true})});
   await agendaEdit.getByLabel(/^Tipo/).selectOption("evaluacion");await agendaEdit.getByLabel("Inicio · Ciudad de México",{exact:true}).fill(tomorrow+"T13:00");
   const rescheduled=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/aurora/operations"&&response.request().method()==="POST"&&response.request().postDataJSON().action==="agenda");
   await agendaEdit.getByRole("button",{name:"Guardar cita",exact:true}).click();const rescheduledResponse=await rescheduled;expect(rescheduledResponse.status()).toBe(200);appointment=(await rescheduledResponse.json()).item;
   expect(appointment).toMatchObject({kind:"evaluacion",candidate_id:candidateId,notes:tag});expect(Date.parse(String(appointment!.starts_at))).toBe(Date.parse(tomorrow+"T13:00:00-06:00"));
   await expect(agendaEdit).not.toBeVisible();await expect(agendaSection.locator("li").filter({has:page.getByText(tag+" Entrevista",{exact:true})})).toContainText("evaluacion");
   await run.settle();await noHorizontalOverflow(page,"agenda y tablero");await evidence(page,testInfo,viewport.name+"-agenda");await run.verify();
  }finally{
   await testInfo.attach("synthetic-records.json",{body:Buffer.from(JSON.stringify({mode:execution().mode,tag,candidate_id:candidateId||null,appointment_id:appointment?.id||null,cleanup:"archive candidate; cancel appointment; no DELETE; workspace/account retirement belongs to operator"},null,2)),contentType:"application/json"});
   if(appointment)await cancelOwnAgenda(page,appointment,tag);if(candidateId)await archiveOwnCandidate(page,candidateId,tag);
  }
 });
 test("biblioteca: filtros, favoritos, enlace autenticado, visor y formato PDF",async({page},testInfo)=>{
  const viewport={name:testInfo.project.name,...(page.viewportSize()||{width:0,height:0})};
  const run=await prepare(page,testInfo);let documentId="",restoreFavorite=false;
  const searchQuery=run.config.mode==="qa"?"LFT vacaciones":"Recursos Humanos";let searchHits:Row[]=[];
  page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(30000);
  type LibraryEvent={event:string;path:string;mode:string|null;page:string|null;status?:number;expected_search?:boolean};
  const recent:LibraryEvent[]=[],clientErrors:string[]=[];let progress=0,lastStage="start";const started=Date.now();
  const record=(event:string,urlString:string,status?:number)=>{
   const url=new URL(urlString);if(url.origin!==run.config.origin||!["/api/aurora/legal","/api/aurora/legal/workbench","/api/aurora/legal/favorites","/api/aurora/legal/bundle","/api/aurora/legal/download","/api/aurora/templates/export"].includes(url.pathname))return;
   const value=url.searchParams.get("mode"),mode=value&&["search","document","article","documents","pages","quality","versions","compare","bootstrap","overview","coverage","reviews"].includes(value)?value:null;
   const pageNumber=url.searchParams.get("page");recent.push({event,path:url.pathname,mode,page:pageNumber&&/^\d{1,6}$/.test(pageNumber)?pageNumber:null,...(status===undefined?{}:{status}),...(mode==="search"?{expected_search:url.searchParams.get("q")===searchQuery}:{})});if(recent.length>40)recent.shift();
  };
  const trackRequest=(request:Request)=>record("request",request.url());
  const trackResponse=(response:import("@playwright/test").Response)=>record("response",response.url(),response.status());
  const trackError=(error:Error)=>clientErrors.push(error.name==="TypeError"&&error.message==="Cannot read properties of undefined (reading 'includes')"?"undefined_text_includes":"client_error");
  page.on("request",trackRequest);page.on("response",trackResponse);page.on("pageerror",trackError);
  const checkpoint=async(stage:string)=>{
   lastStage=stage;const searchInput=await page.locator('input[aria-label="Buscar ley o reglamento"]').evaluateAll((inputs,expected)=>({present:inputs.length===1,expected_value:inputs.length===1&&(inputs[0] as HTMLInputElement).value===expected}),searchQuery);
   const report={stage,mode:run.config.mode,viewport:viewport.name,elapsed_ms:Date.now()-started,network:recent.slice(),client_errors:clientErrors.slice(),search_input:searchInput,physical_device:false};
   console.info("AURORA_LIBRARY_PROGRESS "+JSON.stringify(report));
   const name="library-progress-"+String(++progress).padStart(2,"0")+"-"+stage+".json",path=testInfo.outputPath(name);
   await writeFile(path,JSON.stringify(report,null,2)+"\n");await testInfo.attach(name,{path,contentType:"application/json"});
  };
  try{
   await checkpoint("library-before-login");await login(page);await run.settle();await checkpoint("library-before-catalog");
   const catalog=await api<LegalCatalogPage<Row>>(page,"/api/aurora/legal?mode=documents");expect(catalog.status).toBe(200);
   const target=catalog.body.items.find(item=>item.media_type==="application/pdf");expect(target,"QA needs at least one archived PDF").toBeTruthy();documentId=String(target!.id);
   await checkpoint("library-before-archive");await navigate(page,"library");await page.getByRole("button",{name:"Archivo, NOM y autoridades",exact:true}).click();await run.settle();

   await test.step("Biblioteca: cambiar del catálogo a búsqueda mediante el campo",async()=>{
    await expect(page.locator("article.aur-law-card").filter({has:page.locator('a[href="/api/aurora/legal/download?kind=document&id='+documentId+'"]')})).toBeVisible();
    await checkpoint("search-before-fill");const search=page.getByLabel("Buscar ley o reglamento",{exact:true});
    const searchResponse=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==="/api/aurora/legal"&&url.searchParams.get("mode")==="search"&&url.searchParams.get("q")===searchQuery;},{timeout:30000});
    await search.fill(searchQuery);await checkpoint("search-before-response");
    const found=await searchResponse;expect(found.status()).toBe(200);searchHits=(await found.json()).items as Row[];
    await checkpoint("search-received");await run.settle();await expect(search).toHaveValue(searchQuery);
    await expect(page.locator("article.aur-law-card mark").first()).toBeVisible();
   });
   if(run.config.mode==="qa"){
    let articleId="",manualId="";
    await test.step("Biblioteca real: artículo resaltado y enlace autenticado",async()=>{
     const articleHit=searchHits.find(item=>item.kind==="articulo");expect(articleHit,"Search should expose a real archived article").toBeTruthy();articleId=String(articleHit!.record_id);
     const articleCard=page.locator("article.aur-law-card").filter({has:page.getByRole("heading",{name:String(articleHit!.title),exact:true})}).first();
     await checkpoint("article-before-open");await articleCard.getByRole("button",{name:"Leer texto archivado",exact:true}).click();await run.settle();await expect(page.locator("pre mark").first()).toBeVisible();
     const articleLink=run.config.url+"?legal=article&id="+articleId;
     await checkpoint("article-before-deep-link");await page.goto(articleLink);await run.settle();
     await expect(page.getByRole("button",{name:"Ver documento y otras versiones del artículo",exact:true})).toBeVisible();
     const anonymous=await page.context().browser()!.newContext();
     try{await checkpoint("article-before-anonymous-link");const guest=await anonymous.newPage();guest.setDefaultTimeout(30000);guest.setDefaultNavigationTimeout(30000);await guest.goto(articleLink);await expect(guest.getByLabel("Usuario",{exact:true})).toBeVisible();}finally{await anonymous.close();}
     await checkpoint("article-links-verified");
    });
    await test.step("Biblioteca real: manual sin artículos y página dos",async()=>{
     await checkpoint("manual-before-discovery");
     const discovery=await discoverCatalogItem(catalog.body,item=>item.media_type==="application/pdf"&&/Manual de usuario/i.test(String(item.title)),async offset=>{
      await checkpoint("manual-catalog-offset-"+offset);
      const result=await api<LegalCatalogPage<Row>>(page,"/api/aurora/legal?mode=documents&offset="+offset);
      expect(result.status,"Read the next authenticated catalog page").toBe(200);return result.body;
     });
     const manual=discovery.item;
     await testInfo.attach("manual-catalog-discovery.json",{body:Buffer.from(JSON.stringify({pages:discovery.pages,inspected:discovery.inspected,last_offset:discovery.last_offset,total:discovery.total,document_id:manual?.id||null,first_page_only:false,physical_device:false},null,2)),contentType:"application/json"});
     expect(manual,"QA needs an archived PDF manual in the bounded, paginated catalog").toBeTruthy();manualId=String(manual!.id);
     await checkpoint("manual-before-deep-link");
     const manualResponse=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==="/api/aurora/legal"&&url.searchParams.get("mode")==="document"&&url.searchParams.get("id")===manualId;},{timeout:30000});
     await page.goto(run.config.url+"?legal=document&id="+manualId);const manualResult=await manualResponse;expect(manualResult.status()).toBe(200);
     const manualBody=await manualResult.json();expect(manualBody.total,"The selected manual must be verified to have no indexed articles").toBe(0);
     await run.settle();const navigation=page.getByRole("navigation",{name:"Páginas y apartados del documento",exact:true});await expect(navigation).toBeVisible();
     const secondPage=navigation.getByRole("button").filter({has:page.getByText("Página 2",{exact:true})});
     await checkpoint("manual-before-page-two");await expect(secondPage,"One existing page-two navigation button is required").toHaveCount(1);
     const pageResponse=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==="/api/aurora/legal/workbench"&&url.searchParams.get("mode")==="pages"&&url.searchParams.get("id")===manualId&&url.searchParams.get("page")==="2";},{timeout:30000});
     await secondPage.click();await checkpoint("manual-before-page-response");const pageResult=await pageResponse;expect(pageResult.status()).toBe(200);
     const extracted=(await pageResult.json()).items[0] as {page_number:number;text:string};expect(extracted.page_number).toBe(2);
     await expect(page.getByRole("heading",{name:"Página 2",exact:true})).toBeVisible();await expect(page.locator("pre")).toContainText(extracted.text.slice(0,80));
     await evidence(page,testInfo,viewport.name+"-manual-page");await checkpoint("manual-page-verified");
     await testInfo.attach("real-search-and-navigation.json",{body:Buffer.from(JSON.stringify({query:"LFT vacaciones",search_highlight_visible:true,article_highlight_visible:true,article_id:articleId,authenticated_article_link:true,anonymous_link_requires_login:true,manual_id:manualId,manual_indexed_articles:0,manual_page:2,manual_text_verified:true,physical_device:false},null,2)),contentType:"application/json"});
    });
    await test.step("Biblioteca real: descarga ZIP con índice y originales verificados",async()=>{
     await checkpoint("zip-before-catalog");await navigate(page,"library");await page.getByRole("button",{name:"Archivo, NOM y autoridades",exact:true}).click();await page.getByRole("button",{name:"Textos y artículos",exact:true}).click();await run.settle();
     const expected=catalog.body.items.filter(item=>item.media_type==="application/pdf").slice(0,2);expect(expected).toHaveLength(2);
     await checkpoint("zip-before-selection");
     for(const original of expected){const archiveCard=page.locator("article.aur-law-card").filter({has:page.locator('a[href="/api/aurora/legal/download?kind=document&id='+String(original.id)+'"]')});await archiveCard.getByRole("checkbox",{name:/Seleccionar .* para ZIP/}).check();}
     await checkpoint("zip-before-download");
     const downloadPromise=page.waitForEvent("download",{timeout:30000});await page.getByRole("button",{name:"Descargar selección ZIP",exact:true}).click();const download=await downloadPromise;
     await checkpoint("zip-download-started");expect(await download.failure()).toBeNull();const stream=await download.createReadStream();expect(stream).not.toBeNull();const chunks:Buffer[]=[];for await(const chunk of stream!)chunks.push(Buffer.from(chunk));
     const zip=Buffer.concat(chunks);expect(zip.length).toBeGreaterThan(100);expect(zip.length).toBeLessThan(100*1024*1024);
     const files=unzipSync(zip);expect(Object.keys(files)).toHaveLength(4);
     const index=JSON.parse(strFromU8(files["INDICE.json"])) as {files:{id:string;filename:string;content_hash:string;source_url:string;review_status:string}[]};
     expect(index.files.map(item=>item.id)).toEqual(expected.map(item=>item.id));expect(files["LEEME.txt"]).toBeTruthy();
     let bytes=0;for(const item of index.files){const original=expected.find(row=>row.id===item.id)!;expect(item.filename).toMatch(/^originales\/\d\d_[a-zA-Z0-9_]+\.pdf$/);expect(item.source_url).toBe(original.source_url);expect(item.review_status).toBe(original.review_status);expect(item.content_hash).toBe(original.content_hash);expect(createHash("sha256").update(files[item.filename]).digest("hex")).toBe(original.content_hash);bytes+=files[item.filename].length;}
     await testInfo.attach("real-library-zip.json",{body:Buffer.from(JSON.stringify({scope:"real_browser_generated_zip",documents:index.files.map(item=>({id:item.id,sha256:item.content_hash})),zip_bytes:zip.length,original_bytes:bytes,index_verified:true,original_hashes_verified:true,physical_device:false},null,2)),contentType:"application/json"});
     await page.getByRole("button",{name:"Limpiar selección",exact:true}).click();await checkpoint("zip-verified");
    });
   }else{
    await test.step("Biblioteca fixture: otra consulta y regreso al catálogo",async()=>{
     const search=page.getByLabel("Buscar ley o reglamento",{exact:true}),refinedQuery="Humanos";
     await checkpoint("search-before-refinement");
     const refined=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==="/api/aurora/legal"&&url.searchParams.get("mode")==="search"&&url.searchParams.get("q")===refinedQuery;},{timeout:30000});
     await search.fill(refinedQuery);expect((await refined).status()).toBe(200);await run.settle();await expect(search).toHaveValue(refinedQuery);
     await expect(page.locator("article.aur-law-card mark").first()).toBeVisible();await checkpoint("search-refinement-received");
     const restored=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==="/api/aurora/legal"&&url.searchParams.get("mode")==="documents";},{timeout:30000});
     await page.getByRole("button",{name:"Textos y artículos",exact:true}).click();expect((await restored).status()).toBe(200);await run.settle();
     await expect(search).toHaveValue("");await expect(page.locator("article.aur-law-card").filter({has:page.locator('a[href="/api/aurora/legal/download?kind=document&id='+documentId+'"]')})).toBeVisible();
     await checkpoint("search-returned-to-catalog");
    });
   }
   await checkpoint("filters-before-selection");
   // Wrapped select labels include their option text in Playwright's label matching.
   await page.getByLabel(/^Institución/).selectOption(String(target!.institution));await page.getByLabel(/^Tipo de documento/).selectOption(String(target!.document_type));
   const jurisdiction=String(target!.jurisdiction),scope=page.getByLabel("Ámbito del archivo",{exact:true});const choices=await scope.locator("option").evaluateAll(nodes=>nodes.map(n=>({value:(n as HTMLOptionElement).value,label:n.textContent||""})));
   const chosen=choices.find(c=>c.value===(jurisdiction==="MX"?"MX":jurisdiction.replace(/^MX-/,""))||c.label===jurisdiction.replace(/^MX-/,"")||(c.value==="MEX"&&jurisdiction==="MX-México"));expect(chosen,"Jurisdiction should have a matching UI option").toBeTruthy();await scope.selectOption(chosen!.value);await run.settle();
   const queryJurisdiction=chosen!.value==="MX"?"MX":"MX-"+chosen!.value;
   const sorted=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==="/api/aurora/legal"&&url.searchParams.get("mode")==="documents"&&url.searchParams.get("sort")==="publication"&&url.searchParams.get("institution")===target!.institution&&url.searchParams.get("document_type")===target!.document_type&&url.searchParams.get("jurisdiction")===queryJurisdiction;},{timeout:30000});
   await checkpoint("filters-before-publication-response");await page.getByLabel(/^Orden/).selectOption("publication");const sortedResponse=await sorted;expect(sortedResponse.status()).toBe(200);const sortedItems=(await sortedResponse.json()).items as Row[];
   const dates=sortedItems.map(item=>item.published_date).filter((value):value is string=>typeof value==="string");expect(dates).toEqual([...dates].sort().reverse());
   // The first PDF from title order need not remain on page one after reordering.
   await page.getByLabel(/^Orden/).selectOption("title");await run.settle();
   const card=page.locator("article.aur-law-card").filter({has:page.locator(`a[href="/api/aurora/legal/download?kind=document&id=${documentId}"]`)});await expect(card).toBeVisible();
   await checkpoint("favorite-before-toggle");
   const favorite=card.getByRole("button",{name:/Guardar favorito|Quitar favorito/});const already=await favorite.getAttribute("aria-pressed")==="true";
   if(!already){restoreFavorite=true;await favorite.click();await expect(favorite).toHaveAttribute("aria-pressed","true");}
   await page.getByRole("button",{name:"Mis favoritos",exact:true}).click();await run.settle();await expect(page.locator("article.aur-law-card").filter({has:page.locator(`a[href="/api/aurora/legal/download?kind=document&id=${documentId}"]`)})).toBeVisible();
   await checkpoint("pdf-before-document-link");await page.goto(run.config.url+"?legal=document&id="+documentId);await run.settle();await expect(page.getByRole("button",{name:"Ver PDF",exact:true})).toBeVisible();
   await page.getByRole("button",{name:"Calidad de extracción",exact:true}).click();await run.settle();await page.getByRole("button",{name:"Versiones",exact:true}).click();await run.settle();
   await checkpoint("pdf-before-render");await page.getByRole("button",{name:"Ver PDF",exact:true}).click();const canvas=page.locator('canvas[role="img"]');await expect(canvas).toBeVisible({timeout:45000});await expect.poll(()=>canvas.evaluate(c=>(c as HTMLCanvasElement).width),{timeout:45000}).toBeGreaterThan(0);
   const label=await canvas.getAttribute("aria-label"),pages=Number(label?.match(/de (\d+)/)?.[1]||0);expect(pages).toBeGreaterThan(0);
   if(pages>1){await page.getByRole("button",{name:"Página siguiente",exact:true}).click();await expect(canvas).toHaveAttribute("aria-label",`Página 2 de ${pages}`);}else testInfo.annotations.push({type:"coverage-limit",description:"Chosen real PDF has one page; next-page navigation covered by the two-page fixture only."});
   await noHorizontalOverflow(page,"visor PDF de biblioteca");await evidence(page,testInfo,viewport.name+"-library-pdf");
   await checkpoint("format-before-open");await navigate(page,"templates");await run.settle();await page.getByRole("button",{name:"Usar machote",exact:true}).first().click();
   const previewResponse=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/aurora/templates/export"&&response.request().method()==="POST",{timeout:30000});
   await checkpoint("format-before-preview-response");await page.getByRole("button",{name:"Vista previa PDF paginada",exact:true}).click();const previewResult=await previewResponse;expect(previewResult.status()).toBe(200);
   const previewInput=previewResult.request().postDataJSON(),previewPdf=await PDFDocument.load(await previewResult.body()),previewPages=previewPdf.getPageCount();
   const previewCanvas=page.locator('canvas[role="img"]');await expect(previewCanvas).toBeVisible({timeout:45000});await expect(previewCanvas).toHaveAttribute("aria-label",`Página 1 de ${previewPages}`);
   if(previewPages>1){await page.getByRole("button",{name:"Página siguiente",exact:true}).click();await expect(previewCanvas).toHaveAttribute("aria-label",`Página 2 de ${previewPages}`);}
   await checkpoint("format-before-download");const generatedResponse=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/aurora/templates/export"&&response.request().method()==="POST",{timeout:30000}),formatDownload=page.waitForEvent("download",{timeout:30000});
   await page.getByRole("button",{name:"Descargar PDF",exact:true}).click();const [generatedResult,downloadedFormat]=await Promise.all([generatedResponse,formatDownload]);
   expect(generatedResult.status()).toBe(200);expect(generatedResult.request().postDataJSON()).toEqual(previewInput);expect(await downloadedFormat.failure()).toBeNull();
   const formatStream=await downloadedFormat.createReadStream();expect(formatStream).not.toBeNull();const formatChunks:Buffer[]=[];for await(const chunk of formatStream!)formatChunks.push(Buffer.from(chunk));
   const downloadedPdf=await PDFDocument.load(Buffer.concat(formatChunks));expect(downloadedPdf.getPageCount()).toBe(previewPages);
   expect(downloadedPdf.getPages().map(sheet=>sheet.getSize())).toEqual(previewPdf.getPages().map(sheet=>sheet.getSize()));
   await testInfo.attach("format-preview-download.json",{body:Buffer.from(JSON.stringify({same_generation_input:true,preview_pages:previewPages,downloaded_pages:downloadedPdf.getPageCount(),same_page_sizes:true,second_page_navigated:previewPages>1,byte_identity_required:false,physical_device:false},null,2)),contentType:"application/json"});
   await noHorizontalOverflow(page,"vista previa de formato");await evidence(page,testInfo,viewport.name+"-format-pdf");await run.verify();await checkpoint("library-complete");
  }catch(error){
   await checkpoint("failed-at-"+lastStage);throw error;
  }finally{
   page.off("request",trackRequest);page.off("response",trackResponse);page.off("pageerror",trackError);
   if(restoreFavorite&&documentId){const result=await api(page,"/api/aurora/legal/favorites","POST",{document_id:documentId,favorite:false});expect(result.status,"Restore the QA account's original preference").toBe(200);}
  }
 });
 test("interrupción local: confirma el guardado sin crear otro candidato",async({page},testInfo)=>{
  test.skip(execution().mode!=="fixture","La pérdida de respuesta sólo se induce en el fixture local; nunca en QA o producción.");
  const run=await prepare(page,testInfo,{dropFirstCandidateSaveResponse:true}),tag=syntheticRun(testInfo),name=tag+" Recuperación";
  const posts:Request[]=[];let candidateId="";
  const track=(request:Request)=>{const url=new URL(request.url());if(url.origin===run.config.origin&&url.pathname==="/api/aurora/candidates"&&request.method()==="POST")posts.push(request);};
  page.on("request",track);
  try{
   await login(page);await run.settle();await navigate(page,"candidates");await run.settle();
   await page.getByRole("button",{name:"Nuevo candidato",exact:true}).click();const dialog=page.getByRole("dialog",{name:"Nuevo candidato",exact:true});
   await dialog.getByLabel(/^Nombre completo/).fill(name);await dialog.getByLabel("Fuente del candidato",{exact:true}).fill(tag);
   const sent=page.waitForRequest(request=>new URL(request.url()).pathname==="/api/aurora/candidates"&&request.method()==="POST");
   const recovered=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==="/api/aurora/candidates"&&url.searchParams.has("id")&&response.request().method()==="GET";});
   await dialog.getByRole("button",{name:"Guardar",exact:true}).click();candidateId=(await sent).headers()["x-aurora-request-id"]||"";expect(candidateId).toMatch(/^[a-f0-9-]{36}$/i);
   const checked=await recovered;expect(checked.status()).toBe(200);expect(new URL(checked.url()).searchParams.get("id")).toBe(candidateId);
   expect((await checked.json()).item).toMatchObject({id:candidateId,full_name:name,source:tag});
   await expect(dialog).not.toBeVisible();await expect(page.getByRole("status").filter({hasText:"Guardado confirmado después de comprobar el servidor"})).toBeVisible();await run.settle();
   expect(run.fixture?.faults.candidateSaveResponsesDropped,"A response must actually have been lost after persistence").toBe(1);expect(posts,"The UI must recover by reading, without a second POST").toHaveLength(1);
   const listed=await api<{items:Row[]}>(page,"/api/aurora/candidates");expect(listed.status).toBe(200);expect(listed.body.items.filter(item=>item.source===tag).map(item=>item.id)).toEqual([candidateId]);
   await expect(page.getByRole("button",{name,exact:true})).toBeVisible();await evidence(page,testInfo,testInfo.project.name+"-save-recovered");await run.verify();
  }finally{
   page.off("request",track);if(candidateId)await archiveOwnCandidate(page,candidateId,tag);
   await testInfo.attach("interrupted-save.json",{body:Buffer.from(JSON.stringify({mode:run.config.mode,physical_device:false,candidate_id:candidateId||null,post_attempts:posts.length,responses_dropped:run.fixture?.faults.candidateSaveResponsesDropped||0,scope:"Local fixture only. Row persisted before response was aborted; recovery uses the same ID."},null,2)),contentType:"application/json"});
  }
 });
});
