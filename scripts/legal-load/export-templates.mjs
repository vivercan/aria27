// Reuses Aurora's existing PDF/DOCX exporter. Does not invent or modify bodies.
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
const root = path.resolve(import.meta.dirname, "../..");
const output = path.resolve(process.argv[2] || path.join(root, "_local/legal-load-run/exports"));
await fs.mkdir(output, { recursive: true });
const temporary = await fs.mkdtemp(path.join(root, "node_modules/.aurora-legal-export-"));
try {
  const compiled = path.join(temporary, "exporter.mjs");
  await build({ entryPoints: [path.join(root, "src/lib/aurora/export-document.ts")], bundle: true,
    platform: "node", format: "esm", packages: "external", outfile: compiled });
  const exporter = await import(pathToFileURL(compiled).href);
  const records = JSON.parse(await fs.readFile(process.argv[3] || path.join(import.meta.dirname, "manifests/template_catalog.json"), "utf8"));
  for (const r of records.filter(x => x.source_type === "borrador")) {
    const target = path.join(output, r.template_key + "." + r.format);
    try { await fs.access(target); continue; } catch { /* first generation */ }
    const doc = { title: r.name, body: r.body, scope: r.jurisdiction,
      review: "No revisado por abogado. Completar y revisar.", source: r.source_url, draft: true };
    const data = r.format === "pdf" ? await exporter.exportPdf(doc) : await exporter.exportWord(doc);
    await fs.writeFile(target, data);
  }
} finally { await fs.rm(temporary, { recursive: true, force: true }); }
