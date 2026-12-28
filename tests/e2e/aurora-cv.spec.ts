import { createHash } from "node:crypto";
import { test, expect, type Request } from "@playwright/test";
import { api, archiveOwnCandidate, evidence, execution, login, navigate, noHorizontalOverflow, prepare, syntheticRun, type Row } from "./aurora-ui-helpers";

// TXT extraction and the real queue UI run in the browser. Only fixture-mode APIs
// are intercepted; QA mode uses the same dedicated-workspace guard as other specs.
test.describe("Aurora CV queue", () => {
  test.setTimeout(240_000);

  test("compara dos CV sintéticos, exige revisión, guarda uno y omite el otro", async ({ page }, testInfo) => {
    const run = await prepare(page, testInfo), tag = syntheticRun(testInfo);
    const savedName = tag + " Guardada", skippedName = tag + " Omitida";
    const token = tag.replace(/[^a-z0-9]/gi, "").toLowerCase();
    const files = [
      { name: `${token}-guardar.txt`, mimeType: "text/plain", buffer: Buffer.from([
        `Nombre completo: ${savedName}`, `Correo: ${token}@example.invalid`, "Teléfono: 55 0100 0001",
        "Ciudad: Ciudad de México", "Puesto objetivo: Analista sintético", "Habilidades", "Organización y hojas de cálculo",
        "Experiencia laboral", "Empresa sintética · captura de expedientes de prueba", "",
      ].join("\n")) },
      { name: `${token}-omitir.txt`, mimeType: "text/plain", buffer: Buffer.from([
        `Nombre completo: ${skippedName}`, `Correo: omitido.${token}@example.invalid`, "Teléfono: 55 0100 0002",
        "Ciudad: Puebla", "Puesto objetivo: Auxiliar sintético", "Habilidades", "Archivo de pruebas", "",
      ].join("\n")) },
    ];
    const mutations: string[] = [];
    const track = (request: Request) => {
      const url = new URL(request.url());
      if (url.origin === run.config.origin && request.method() === "POST" && ["/api/aurora/candidates", "/api/aurora/documents"].includes(url.pathname)) mutations.push(url.pathname);
    };
    let candidateId = "", documentId = "", archived = false, skipped = false;
    page.on("request", track);
    try {
      await login(page); // In QA, verifies a qa50_* admin and the dedicated QA company before writes.
      await run.settle(); await navigate(page, "candidates"); await run.settle();
      const trigger = page.getByRole("button", { name: "Cargar CV y leer datos", exact: true });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Cola de currículums", exact: true });
      await expect(dialog).toBeVisible();
      await dialog.getByLabel("Seleccionar currículums", { exact: true }).setInputFiles(files);

      const queue = dialog.locator("ol > li"), original = dialog.locator("pre");
      await expect(queue).toHaveCount(2);
      await expect(queue.nth(0)).toHaveText(files[0].name + " · revisión");
      await expect(queue.nth(1)).toHaveText(files[1].name + " · pendiente");
      await expect(dialog.getByRole("heading", { name: "Original · " + files[0].name, exact: true })).toBeVisible();
      await expect(original).toHaveText(files[0].buffer.toString("utf8"));
      await expect(dialog.getByRole("link", { name: "Abrir copia del original seleccionado", exact: true })).toHaveAttribute("href", /^blob:/);
      await expect(dialog.getByLabel("Nombre completo", { exact: true })).toHaveValue(savedName);
      await expect(dialog.getByLabel("Correo", { exact: true })).toHaveValue(token + "@example.invalid");
      await expect(dialog.getByLabel("Teléfono", { exact: true })).toHaveValue("55 0100 0001");
      await expect(dialog.getByLabel("Ciudad", { exact: true })).toHaveValue("Ciudad de México");
      await expect(dialog.getByLabel("Puesto buscado", { exact: true })).toHaveValue("Analista sintético");
      await expect(dialog.getByLabel("Habilidades", { exact: true })).toHaveValue("Organización y hojas de cálculo");
      await expect(dialog.getByLabel("Experiencia", { exact: true })).toHaveValue("Empresa sintética · captura de expedientes de prueba");
      await expect(dialog.getByLabel("Habilidades", { exact: true })).toHaveAccessibleName("Habilidades");
      await expect(dialog.getByLabel("Experiencia", { exact: true })).toHaveAccessibleName("Experiencia");

      // Reviewing a corrected field must not change the displayed original.
      await dialog.getByLabel("Puesto buscado", { exact: true }).fill("Analista sintético revisado");
      await dialog.getByLabel("Procedencia", { exact: true }).fill(tag);
      await expect(original).toHaveText(files[0].buffer.toString("utf8"));
      const consent = dialog.getByRole("checkbox", { name: "Revisé los datos contra el CV y cuento con autorización para incorporarlo al proceso.", exact: true });
      const save = dialog.getByRole("button", { name: "Guardar y continuar", exact: true });
      await expect(consent).not.toBeChecked(); await expect(save).toBeDisabled();
      expect(mutations, "Reading and editing a CV must not create records before consent").toEqual([]);
      await noHorizontalOverflow(page, "comparación del CV y campos extraídos");
      await evidence(page, testInfo, testInfo.project.name + "-cv-review");
      await consent.check(); await expect(save).toBeEnabled();

      const created = page.waitForResponse(response => new URL(response.url()).pathname === "/api/aurora/candidates" && response.request().method() === "POST");
      const attached = page.waitForResponse(response => new URL(response.url()).pathname === "/api/aurora/documents" && response.request().method() === "POST");
      await save.click();
      const candidateResponse = await created;
      candidateId = String((await candidateResponse.json()).item?.id || "");
      expect(candidateResponse.status()).toBe(201); expect(candidateId).toMatch(/^[a-f0-9-]{36}$/i);
      const documentResponse = await attached;
      documentId = String((await documentResponse.json()).item?.id || "");
      expect(documentResponse.status()).toBe(201); expect(documentId).toMatch(/^[a-f0-9-]{36}$/i);

      // A saved first item advances to the second, whose own consent starts clear.
      await expect(queue.nth(0)).toHaveText(files[0].name + " · guardado");
      await expect(queue.nth(1)).toHaveText(files[1].name + " · revisión");
      await expect(dialog.getByLabel("Nombre completo", { exact: true })).toHaveValue(skippedName);
      await expect(original).toHaveText(files[1].buffer.toString("utf8"));
      await expect(consent).not.toBeChecked(); await expect(save).toBeDisabled();
      await run.settle();
      expect(mutations).toEqual(["/api/aurora/candidates", "/api/aurora/documents"]);
      await dialog.getByRole("button", { name: "Omitir este archivo y continuar", exact: true }).click();
      await expect(queue.nth(1)).toHaveText(files[1].name + " · omitido");
      skipped = true;
      await expect(dialog.getByRole("status")).toHaveText("Cola procesada. Revisa los archivos con error o incorpora otro grupo.");
      await expect(dialog.getByLabel("Seleccionar currículums", { exact: true })).toBeVisible();
      await expect(dialog.locator("form")).toHaveCount(0);
      await evidence(page, testInfo, testInfo.project.name + "-cv-queue-complete");
      await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
      await expect(dialog).not.toBeVisible(); await expect(trigger).toBeFocused(); await run.settle();

      const candidates = await api<{ items: Row[] }>(page, "/api/aurora/candidates");
      expect(candidates.status).toBe(200);
      const ownCandidates = candidates.body.items.filter(item => String(item.full_name).includes(tag));
      expect(ownCandidates).toHaveLength(1);
      expect(ownCandidates[0]).toMatchObject({ id: candidateId, full_name: savedName, source: tag, desired_role: "Analista sintético revisado" });
      const metadata = await api<{ item: Row }>(page, `/api/aurora/documents?id=${documentId}&metadata=1`);
      expect(metadata.status).toBe(200);
      expect(metadata.body.item).toMatchObject({
        id: documentId, candidate_id: candidateId, name: files[0].name, category: "CV", mime_type: "text/plain",
        size_bytes: files[0].buffer.length, content_sha256: createHash("sha256").update(files[0].buffer).digest("hex"),
      });
      const documents = await api<{ items: Row[] }>(page, "/api/aurora/documents");
      expect(documents.status).toBe(200);
      expect(documents.body.items.filter(item => item.candidate_id === candidateId).map(item => item.id)).toEqual([documentId]);
      expect(documents.body.items.some(item => item.name === files[1].name)).toBe(false);
      expect(mutations, "Omitting a file must not create a candidate or an original").toEqual(["/api/aurora/candidates", "/api/aurora/documents"]);
      await run.verify();
    } finally {
      page.off("request", track);
      try {
        if (candidateId) { await archiveOwnCandidate(page, candidateId, tag); archived = true; }
      } finally {
        await testInfo.attach("synthetic-cv-records.json", {
          body: Buffer.from(JSON.stringify({ mode: execution().mode, viewport: testInfo.project.name, physical_device: false, tag,
            candidate_id: candidateId || null, document_id: documentId || null, candidate_archived: archived,
            file_count: 2, retained_originals: documentId ? 1 : 0, skipped_files: skipped ? 1 : 0,
            cleanup: "Archive only this run's marked candidate; retain its authorized synthetic original; no DELETE. Operator retires QA accounts/workspace.",
          }, null, 2)), contentType: "application/json",
        });
      }
    }
  });
});
