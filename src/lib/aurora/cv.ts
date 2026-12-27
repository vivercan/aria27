export type CvFields = { full_name: string; email: string; phone: string; location: string; desired_role: string; skills: string; experience: string; source: string };
export type ExtractedCv = { pages: { page: number; text: string; method: "text" | "ocr" }[]; totalPages: number; partial: boolean; fields: CvFields };
export const MAX_CV_BYTES = 4 * 1024 * 1024;
export const MAX_CV_PAGES = 12;
const headings = /^(experiencia(?:\s+laboral)?|habilidades|competencias|formaci[oó]n|educaci[oó]n|idiomas|referencias|contacto|perfil(?:\s+profesional)?)\s*[:\-]?$/i;
export function suggestCvFields(text: string, filename: string): CvFields {
  const lines = text.replace(/\r/g, "").split("\n").map(x => x.trim()).filter(Boolean);
  const result: CvFields = { full_name: "", email: "", phone: "", location: "", desired_role: "", skills: "", experience: "", source: `CV aportado: ${filename}`.slice(0, 300) };
  result.email = text.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i)?.[0] || "";
  const phoneLine = lines.find(x => /^(tel[eé]fono|tel\.?|celular|m[oó]vil|whatsapp)\s*:/i.test(x));
  result.phone = phoneLine?.replace(/^[^:]+:\s*/, "").slice(0, 40) || "";
  result.location = lines.find(x => /^(ciudad|ubicaci[oó]n|residencia)\s*:/i.test(x))?.replace(/^[^:]+:\s*/, "").slice(0, 150) || "";
  result.desired_role = lines.find(x => /^(puesto(?: objetivo| solicitado)?|cargo objetivo)\s*:/i.test(x))?.replace(/^[^:]+:\s*/, "").slice(0, 200) || "";
  const named = lines.find(x => /^nombre(?: completo)?\s*:/i.test(x));
  const first = named?.replace(/^[^:]+:\s*/, "") || lines.slice(0, 4).find(x => /^[\p{L} .'-]+$/u.test(x) && x.split(/\s+/).length >= 2 && x.split(/\s+/).length <= 6 && !/curr[ií]cul|curriculum|vitae|resumen|perfil|experiencia|formaci[oó]n|habilidades/i.test(x));
  result.full_name = (first || "").slice(0, 200);
  let section: "skills" | "experience" | null = null;
  for (const line of lines) {
    if (headings.test(line)) { section = /^experiencia/i.test(line) ? "experience" : /^(habilidades|competencias)/i.test(line) ? "skills" : null; continue; }
    if (section) result[section] += (result[section] ? "\n" : "") + line;
  }
  result.skills = result.skills.slice(0, 3000); result.experience = result.experience.slice(0, 4000);
  return result;
}

/** Local browser extraction: no candidate document is sent to a model or public OCR service. */
export async function extractCv(file: File, progress: (message: string) => void, signal: AbortSignal): Promise<ExtractedCv> {
  if (!file.size || file.size > MAX_CV_BYTES) throw new Error("Usa un archivo de hasta 4 MB");
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!["pdf", "docx", "txt", "png", "jpg", "jpeg"].includes(extension || "")) throw new Error("Usa PDF, DOCX, TXT, JPG o PNG");
  const base = new URL("/aurora-rh/document-tools/", window.location.origin).href;
  const pages: ExtractedCv["pages"] = []; let totalPages = 1, truncated = false;
  let worker: import("tesseract.js").Worker | undefined;
  const check = () => { if (signal.aborted) throw new Error("Lectura cancelada"); };
  const stop = () => { void worker?.terminate(); };
  signal.addEventListener("abort", stop, { once: true });
  async function ocr(image: HTMLCanvasElement | File) {
    check();
    if (!worker) {
      const { createWorker, PSM } = await import("tesseract.js");
      worker = await createWorker("spa", 1, { workerPath: base + "worker.min.js", corePath: base + "core", langPath: base, workerBlobURL: false, cacheMethod: "none" });
      check(); await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    }
    const result = await worker.recognize(image); check(); return result.data.text;
  }
  try {
    if (extension === "txt") {
      const text = await file.text(); if (text.includes("\0")) throw new Error("El archivo no contiene texto válido");
      truncated = text.length > 100000; pages.push({ page: 1, method: "text", text: text.slice(0, 100000) });
    } else if (extension === "docx") {
      const { unzipSync, strFromU8 } = await import("fflate");
      const archive = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: entry => entry.name === "word/document.xml" && entry.originalSize <= 2 * 1024 * 1024 });
      if (!archive["word/document.xml"] || archive["word/document.xml"].length > 2 * 1024 * 1024) throw new Error("El Word no contiene un documento compatible o es demasiado grande");
      const xml = strFromU8(archive["word/document.xml"]);
      if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("Documento XML no compatible");
      const parsed = new DOMParser().parseFromString(xml, "application/xml");
      if (parsed.querySelector("parsererror")) throw new Error("No se pudo leer el Word");
      const text = [...parsed.getElementsByTagNameNS("*", "p")].map(p => [...p.getElementsByTagNameNS("*", "t")].map(t => t.textContent || "").join("")).join("\n");
      truncated = text.length > 100000; pages.push({ page: 1, method: "text", text: text.slice(0, 100000) });
    } else if (extension === "pdf") {
      const pdfjs = await import("pdfjs-dist"); pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
      const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: base + "cmaps/", cMapPacked: true, standardFontDataUrl: base + "standard_fonts/", wasmUrl: base + "wasm/", enableXfa: false, maxImageSize: 8_000_000 });
      const cancel = () => { void task.destroy(); }; signal.addEventListener("abort", cancel, { once: true });
      try {
        const pdf = await task.promise; totalPages = pdf.numPages;
        for (let n = 1; n <= Math.min(pdf.numPages, MAX_CV_PAGES); n++) {
          check(); progress(`Leyendo página ${n} de ${pdf.numPages}`);
          const page = await pdf.getPage(n), content = await page.getTextContent();
          let text = content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("");
          let method: "text" | "ocr" = "text";
          if (text.trim().length < 30) {
            progress(`Reconociendo texto de la página ${n}`); method = "ocr";
            const view = page.getViewport({ scale: 1 }); const scale = Math.min(2, Math.sqrt(3_000_000 / (view.width * view.height)));
            const viewport = page.getViewport({ scale }), canvas = document.createElement("canvas");
            canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
            await page.render({ canvas, viewport }).promise;
            text = await ocr(canvas); canvas.width = 0; canvas.height = 0;
          }
          truncated ||= text.length > 20000; pages.push({ page: n, text: text.slice(0, 20000), method }); page.cleanup();
        }
      } finally { signal.removeEventListener("abort", cancel); await task.destroy(); }
    } else {
      progress("Reconociendo el texto de la imagen");
      const bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 16_000_000) { bitmap.close(); throw new Error("Reduce la imagen a menos de 16 megapíxeles"); }
      const canvas = document.createElement("canvas"), scale = Math.min(1, Math.sqrt(3_000_000 / (bitmap.width * bitmap.height)));
      canvas.width = Math.ceil(bitmap.width * scale); canvas.height = Math.ceil(bitmap.height * scale); canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      pages.push({ page: 1, method: "ocr", text: (await ocr(canvas)).slice(0, 100000) }); canvas.width = 0; canvas.height = 0;
    }
    check(); const text = pages.map(p => p.text).join("\n");
    if (!text.trim()) throw new Error("No se encontró texto legible. Puedes capturar los datos manualmente.");
    return { pages, totalPages, partial: truncated || totalPages > MAX_CV_PAGES, fields: suggestCvFields(text, file.name) };
  } finally { signal.removeEventListener("abort", stop); await worker?.terminate(); }
}
