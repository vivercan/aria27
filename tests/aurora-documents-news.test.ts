import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { exportPdf, exportWord } from "@/lib/aurora/export-document";
import { dailyTip } from "@/lib/aurora/daily-tips";
import { parseLegalCatalog, parseImssNews, officialUrl } from "@/lib/aurora/knowledge-parser";
import snapshot from "@/lib/aurora/knowledge-snapshot.json";
const doc = { title: "Constancia · revisión", body: "María Muñoz, contratación y capacitación.\nTexto <script>sin ejecutar</script>.", scope: "Aguascalientes", review: "Pendiente de revisión", source: "https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf", draft: true };
describe("Documentos reales y fuentes oficiales", () => {
  it("genera un Word editable con acentos y texto escapado, sin contenido activo", async () => {
    const buffer = await exportWord(doc), zip = await JSZip.loadAsync(buffer), xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("María Muñoz"); expect(xml).toContain("BORRADOR"); expect(xml).toContain("Aguascalientes"); expect(xml).toContain("&lt;script&gt;");
    expect(Object.keys(zip.files).some(n => /vbaProject|externalLink/.test(n))).toBe(false);
  });
  it("genera PDF paginado, legible y sin truncar documentos largos", async () => {
    const bytes = await exportPdf({ ...doc, body: Array.from({ length: 160 }, (_, i) => `Renglón ${i}: ${doc.body}`).join("\n") });
    const pdf = await PDFDocument.load(bytes); expect(pdf.getPageCount()).toBeGreaterThan(3); expect(pdf.getTitle()).toBe(doc.title);
  });
  it("no sustituye silenciosamente caracteres que el PDF no pueda representar", async () => { await expect(exportPdf({ ...doc, body: "Nombre 😀" })).rejects.toThrow("Descarga Word"); });
  it("toma el día de México y cambia el consejo al cambiar el día local", () => {
    expect(dailyTip(new Date("2026-12-21T05:59:00Z")).day).toBe("2026-12-20");
    expect(dailyTip(new Date("2026-12-21T06:00:00Z")).day).toBe("2026-12-21");
    expect(dailyTip(new Date("2026-12-21T05:59:00Z")).title).not.toBe(dailyTip(new Date("2026-12-21T06:00:00Z")).title);
  });
  it("mantiene enlaces de leyes en la fuente y bloquea esquemas activos", () => {
    expect(officialUrl("javascript:alert(1)", "https://example.invalid")).toBe("");
    expect(parseLegalCatalog('<table><tr><td>1</td><td>Ley falsa</td><td>20/12/2026</td><td><a href="https://evil.example/file.pdf">PDF</a></td></tr></table>', "ley")).toEqual([]);
    expect(snapshot.states).toHaveLength(32); expect(snapshot.entries.filter(e => e.kind === "ley").length).toBeGreaterThan(300);
    for (const entry of snapshot.entries) { expect(new URL(entry.pdf).hostname).toBe("www.diputados.gob.mx"); if (entry.word) expect(new URL(entry.word).hostname).toBe("www.diputados.gob.mx"); expect(entry.title).not.toContain("�"); }
  });
  it("omite enlaces mal formados del archivo IMSS y conserva artículos canónicos", () => {
    const hrefs = [
      "/prensa/archivo/202612/650",
      "https://www.imss.gob.mx/prensa/archivo/202612/646",
      "/https%3A//www.imss.gob.mx/prensa/archivo/202612/628",
      "https://evil.example/prensa/archivo/202612/628",
      "/otra-ruta/prensa/archivo/202612/628",
    ];
    const news = parseImssNews(hrefs.map(href => `<a href="${href}">Seguridad social para las personas trabajadoras</a>`).join(""));
    expect(news.map(item => item.url)).toEqual([
      "https://www.imss.gob.mx/prensa/archivo/202612/650",
      "https://www.imss.gob.mx/prensa/archivo/202612/646",
    ]);
  });
});
