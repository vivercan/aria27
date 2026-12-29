import { createHash, randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { fields } from "../../src/lib/aurora/fields";
import { api, archiveOwnCandidate, evidence, login, navigate, noHorizontalOverflow, prepare, syntheticRun, type Row } from "./aurora-ui-helpers";

async function closeOwnVacancy(page: Page, id: string, tag: string) {
  const current = await api<{ item: Row }>(page, "/api/aurora/vacancies?id=" + id);
  expect(current.status).toBe(200);
  expect(current.body.item.title).toBe(tag + " Vacante");
  expect(current.body.item.description).toBe(tag);
  const values = Object.fromEntries(fields.vacancies.map(field => [field.key, current.body.item[field.key]]));
  const result = await api(page, "/api/aurora/vacancies/" + id, "PATCH", { updated_at: current.body.item.updated_at, values: { ...values, status: "cerrada" } });
  expect(result.status, "Close only this run's synthetic vacancy; retain its history").toBe(200);
}

test.describe("Aurora functional follow-up evidence", () => {
  test.setTimeout(240000);
  test("vacante filtra candidatos, conserva responsable y muestra días, requisitos y atención", async ({ page }, testInfo) => {
    const run = await prepare(page, testInfo), tag = syntheticRun(testInfo);
    page.setDefaultTimeout(30000); page.setDefaultNavigationTimeout(30000);
    const name = tag + " Vinculado", otherName = tag + " Sin vacante";
    const candidates: string[] = [];
    let vacancyId = "", documentId = "", observedDays: number | null = null;
    try {
      await login(page); await run.settle();
      const vacancy = await api<{ item: Row }>(page, "/api/aurora/vacancies", "POST", {
        title: tag + " Vacante", department: "Pruebas", location: "Entorno sintético",
        status: "abierta", description: tag, requirements: "Revisión sintética",
      });
      expect(vacancy.status).toBe(201); vacancyId = String(vacancy.body.item.id);
      for (const [fullName, linkedVacancy] of [[name, vacancyId], [otherName, null]]) {
        const created = await api<{ item: Row }>(page, "/api/aurora/candidates", "POST", {
          full_name: fullName, desired_role: "Analista QA", email: "", phone: "", location: "",
          vacancy_id: linkedVacancy, stage: "nuevo", source: tag, skills: "", experience: "", notes: "",
        });
        expect(created.status).toBe(201); candidates.push(String(created.body.item.id));
      }
      const candidateId = candidates[0], original = "CV sintético de " + name + "\n";
      const originalId = randomUUID(), fileName = "Followup-" + originalId + ".txt";
      const upload = await page.evaluate(async ({ candidateId, original, originalId, fileName }) => {
        const body = new FormData();
        body.set("candidate_id", candidateId); body.set("category", "CV");
        body.set("file", new File([original], fileName, { type: "text/plain" }));
        const response = await fetch("/api/aurora/documents", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "X-Aurora-Request-Id": originalId }, body });
        return { status: response.status, body: await response.json() };
      }, { candidateId, original, originalId, fileName });
      // Upload returns a receipt. Verify persisted fields through the authenticated
      // metadata endpoint, then read back the original rather than trusting the receipt.
      expect(upload.status).toBe(201); documentId = String(upload.body.item.id);
      expect(documentId).toBe(originalId);
      const expectedOriginalHash = createHash("sha256").update(original).digest("hex");
      const metadata = await api<{ item: Row }>(page, "/api/aurora/documents?id=" + documentId + "&metadata=1");
      expect(metadata.status).toBe(200);
      expect(metadata.body.item).toMatchObject({
        id: originalId, candidate_id: candidateId, person_id: null, evaluation_id: null,
        name: fileName, category: "CV", mime_type: "text/plain", size_bytes: Buffer.byteLength(original),
        content_sha256: expectedOriginalHash,
      });
      const download = await api<{ url: string }>(page, "/api/aurora/documents?id=" + documentId);
      expect(download.status).toBe(200); expect(typeof download.body.url).toBe("string");
      let readback: { status: number; bytes: number[] };
      if (run.config.mode === "fixture") {
        // The loopback fixture intercepts browser requests and returns its uploaded bytes.
        readback = await page.evaluate(async url => {
          try {
            const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30000) });
            return { status: response.status, bytes: response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : [] };
          } catch { return { status: 0, bytes: [] }; }
        }, download.body.url);
      } else {
        // An authorized signed download does not require cross-origin browser fetch/CORS.
        // Never expose its temporary URL through an assertion or network exception.
        try {
          const response = await page.request.get(download.body.url, { timeout: 30000, failOnStatusCode: false });
          readback = { status: response.status(), bytes: response.ok() ? Array.from(await response.body()) : [] };
        } catch { readback = { status: 0, bytes: [] }; }
      }
      expect(readback.status, "Read the authorized synthetic original").toBe(200);
      expect(readback.bytes.length).toBe(Buffer.byteLength(original));
      const actualOriginalHash = createHash("sha256").update(Buffer.from(readback.bytes)).digest("hex");
      expect(actualOriginalHash).toBe(expectedOriginalHash);
      const originalVerification = {
        metadata_status: metadata.status, download_status: readback.status, bytes: readback.bytes.length,
        expected_sha256: expectedOriginalHash, actual_sha256: actualOriginalHash,
      };
      await testInfo.attach("follow-up-original.json", {
        body: Buffer.from(JSON.stringify({ original_id: documentId, ...originalVerification }, null, 2)),
        contentType: "application/json",
      });
      const lookups = await api<{ accounts: Row[] }>(page, "/api/aurora/operations?mode=lookups");
      expect(lookups.status).toBe(200); expect(lookups.body.accounts.length).toBeGreaterThan(0);
      const assignee = lookups.body.accounts[0];
      const overview = await api<{ today: string; until: string }>(page, "/api/aurora/operations");
      expect(overview.status).toBe(200);
      const lastDay = new Date(overview.body.today + "T12:00:00Z"); lastDay.setUTCDate(lastDay.getUTCDate() + 7);
      expect(overview.body.until).toBe(lastDay.toISOString().slice(0, 10));

      // Reload after API setup so the rendered app reads the real persisted rows.
      await page.reload(); await expect(page.getByLabel("Secciones", { exact: true })).toBeAttached(); await run.settle(); await navigate(page, "operations"); await run.settle();
      const lastDayLabel = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" }).format(lastDay);
      await expect(page.getByText("Vencidos y próximos siete días · hasta " + lastDayLabel, { exact: false })).toBeVisible();
      const requirements = page.locator("section").filter({ has: page.getByRole("heading", { name: "Responsables y requisitos de vacantes", exact: true }) });
      await requirements.getByLabel(/^Vacante/).selectOption(vacancyId);
      await requirements.getByLabel(/^Responsable/).selectOption(String(assignee.id));
      await requirements.getByLabel(/^Documentos requeridos · uno por línea/).fill("CV\nAutorización");
      const saved = page.waitForResponse(response => new URL(response.url()).pathname === "/api/aurora/operations" && response.request().method() === "POST" && response.request().postDataJSON().action === "vacancy");
      await requirements.getByRole("button", { name: "Guardar requisitos y responsable", exact: true }).click();
      expect((await saved).status()).toBe(200); await run.settle();
      const persistedVacancy = await api<{ item: Row }>(page, "/api/aurora/vacancies?id=" + vacancyId);
      expect(persistedVacancy.status).toBe(200);
      expect(persistedVacancy.body.item).toMatchObject({ assigned_account_id: assignee.id, document_checklist: ["CV", "Autorización"] });
      await expect(requirements.getByLabel(/^Responsable/)).toHaveValue(String(assignee.id));
      await expect(requirements.getByLabel(/^Documentos requeridos · uno por línea/)).toHaveValue("CV\nAutorización");

      await navigate(page, "candidates"); await run.settle();
      await page.getByRole("button", { name: "Ver tablero por etapa y vacante", exact: true }).click(); await run.settle();
      const board = page.locator("section").filter({ has: page.getByRole("heading", { name: "Tablero por etapa", exact: true }) });
      const selectedCard = board.locator("article").filter({ has: page.getByText(name, { exact: true }) });
      const otherCard = board.locator("article").filter({ has: page.getByText(otherName, { exact: true }) });
      await expect(selectedCard).toBeVisible(); await expect(otherCard).toBeVisible();
      await board.getByLabel(/^Vacante/).selectOption(vacancyId);
      await expect(selectedCard).toBeVisible(); await expect(otherCard).toHaveCount(0);
      await board.getByLabel(/^Vacante/).selectOption("none");
      await expect(selectedCard).toHaveCount(0); await expect(otherCard).toBeVisible();
      await board.getByLabel(/^Vacante/).selectOption(vacancyId);
      await selectedCard.getByRole("button", { name: "Mover / seguimiento", exact: true }).click();
      const follow = page.locator("form").filter({ has: page.getByRole("heading", { name: "Seguimiento · " + name, exact: true }) });
      await expect(follow.getByText("Presente: CV", { exact: true })).toBeVisible();
      await expect(follow.getByText("Pendiente: Autorización", { exact: true })).toBeVisible();
      await expect(follow.getByText("Comprobación de presencia en archivos cargados, según su tipo; no valida su contenido.", { exact: true })).toBeVisible();
      await follow.getByLabel(/^Etapa/).selectOption("entrevista");
      await follow.getByLabel("Próximo seguimiento", { exact: true }).fill(overview.body.today);
      await follow.getByRole("button", { name: "Guardar seguimiento", exact: true }).click();
      await expect(follow).not.toBeVisible(); await run.settle();
      const persisted = await api<{ item: Row }>(page, "/api/aurora/candidates?id=" + candidateId);
      expect(persisted.status).toBe(200); expect(persisted.body.item.stage).toBe("entrevista");
      expect(persisted.body.item.follow_up_on).toBe(overview.body.today);
      expect(persisted.body.item.stage_entered_at).toEqual(expect.any(String));
      const entered = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(String(persisted.body.item.stage_entered_at)));
      const currentDay = await page.evaluate(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
      observedDays = Math.max(0, Math.round((Date.parse(currentDay + "T00:00:00Z") - Date.parse(entered + "T00:00:00Z")) / 86400000));
      await expect(selectedCard.getByText(observedDays + " días en esta etapa", { exact: true })).toBeVisible();
      const followDate = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "America/Mexico_City" }).format(new Date(overview.body.today + "T12:00:00Z"));
      await expect(selectedCard.getByText("Seguimiento: " + followDate, { exact: true })).toBeVisible();
      await evidence(page, testInfo, testInfo.project.name + "-vacancy-stage-days");

      await navigate(page, "home"); await run.settle();
      const attention = page.locator("details").filter({ has: page.locator("summary").filter({ hasText: "Atención hoy" }) });
      await expect(attention.getByRole("button", { name, exact: true })).toBeVisible();
      await expect(attention.getByRole("button", { name: otherName, exact: true })).toHaveCount(0);
      await attention.getByRole("button", { name, exact: true }).click(); await run.settle();
      const detail = page.getByRole("dialog", { name, exact: true });
      await expect(detail).toBeVisible(); await expect(detail.getByLabel("Nombre completo", { exact: false })).toHaveValue(name);
      await evidence(page, testInfo, testInfo.project.name + "-attention-detail");
      await detail.getByRole("button", { name: "Cerrar", exact: true }).click();
      await noHorizontalOverflow(page, "seguimiento y atención"); await run.verify();
      await testInfo.attach("functional-follow-up.json", { body: Buffer.from(JSON.stringify({
        mode: run.config.mode, viewport: testInfo.project.name, physical_device: false,
        vacancy_id: vacancyId, candidate_ids: candidates, original_id: documentId,
        original_verification: originalVerification,
        vacancy_filter: ["all", "linked", "unassigned"], persisted_assignee: assignee.id,
        current_stage_days: observedDays, follow_up_on: overview.body.today,
        checklist: { CV: "presente", Autorización: "pendiente" }, attention_opens_own_detail: true,
      }, null, 2)), contentType: "application/json" });
    } finally {
      for (const id of candidates) await archiveOwnCandidate(page, id, tag);
      if (vacancyId) await closeOwnVacancy(page, vacancyId, tag);
      await testInfo.attach("functional-follow-up-cleanup.json", { body: Buffer.from(JSON.stringify({
        candidate_ids: candidates, vacancy_id: vacancyId || null, original_id: documentId || null,
        cleanup: "Archive only run-marked candidates; close run-marked vacancy; retain original and history. Operator retires temporary accounts/workspace.",
      }, null, 2)), contentType: "application/json" });
    }
  });
});
