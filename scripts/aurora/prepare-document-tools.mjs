import { cpSync, mkdirSync, readdirSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL("../../", import.meta.url));
const out = join(root, "public/aurora-rh/document-tools");
mkdirSync(out, { recursive: true });
copyFileSync(join(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"), join(out, "pdf.worker.min.mjs"));
for (const folder of ["cmaps", "standard_fonts", "wasm"]) cpSync(join(root, "node_modules/pdfjs-dist", folder), join(out, folder), { recursive: true });
copyFileSync(join(root, "node_modules/tesseract.js/dist/worker.min.js"), join(out, "worker.min.js"));
mkdirSync(join(out, "core"), { recursive: true });
for (const file of readdirSync(join(root, "node_modules/tesseract.js-core"))) {
  if (/^tesseract-core.*\.(?:js|wasm)$/.test(file)) copyFileSync(join(root, "node_modules/tesseract.js-core", file), join(out, "core", file));
}
copyFileSync(join(root, "node_modules/@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz"), join(out, "spa.traineddata.gz"));
for (const [name, source] of [["PDFJS-LICENSE", "pdfjs-dist/LICENSE"], ["TESSERACT-LICENSE", "tesseract.js/LICENSE.md"]]) copyFileSync(join(root, "node_modules", source), join(out, name));
console.log("Aurora: PDF y OCR preparados en el dominio propio.");
