import { Document, Packer, Paragraph, TextRun, Header, Footer, PageNumber } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
export type ExportDocument = { title: string; body: string; scope: string; review: string; source: string; draft: boolean };
const paragraphs = (doc: ExportDocument) => [doc.draft ? "BORRADOR · Completar y revisar antes de utilizar." : "Plantilla revisada por el responsable indicado.", `Ámbito: ${doc.scope}`, doc.review, ...(doc.source ? [`Referencia: ${doc.source}`] : []), "", ...doc.body.replace(/\r\n/g, "\n").split("\n")];
function wordDocument(doc: ExportDocument): Document {
  const file = new Document({ creator: "AURORA RH", title: doc.title, description: doc.review, styles: { default: { document: { run: { font: "Arial", size: 22 }, paragraph: { spacing: { after: 140, line: 290 } } } } }, sections: [{
    properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 } } },
    headers: { default: new Header({ children: [new Paragraph({ children: [new TextRun({ text: "AURORA RH · INGENIO CON ALAS", size: 18, color: "2456A6" })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ children: [new TextRun({ children: ["Página ", PageNumber.CURRENT, " de ", PageNumber.TOTAL_PAGES], size: 18, color: "657085" })] })] }) },
    children: [new Paragraph({ children: [new TextRun({ text: doc.title, bold: true, size: 32, color: "172B4D" })], spacing: { after: 280 } }), ...paragraphs(doc).map(text => new Paragraph({ children: [new TextRun({ text })] }))],
  }] });
  return file;
}
export async function exportWord(doc: ExportDocument): Promise<Buffer> {
  return Packer.toBuffer(wordDocument(doc));
}
export async function exportWordBlob(doc: ExportDocument): Promise<Blob> {
  return Packer.toBlob(wordDocument(doc));
}
export async function exportPdf(doc: ExportDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create(); pdf.setTitle(doc.title); pdf.setAuthor("AURORA RH"); pdf.setLanguage("es-MX");
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const allText = [doc.title, ...paragraphs(doc)].join("\n");
  const supported = new Set(font.getCharacterSet());
  if ([...allText].some(c => !["\n", "\r", "\t"].includes(c) && !supported.has(c.codePointAt(0)!))) throw new Error("Este contenido incluye símbolos que la fuente PDF no admite. Descarga Word para conservarlos o reemplázalos en el formato.");
  let page = pdf.addPage([612, 792]), y = 710;
  const newPage = () => { page = pdf.addPage([612, 792]); y = 710; };
  const write = (text: string, size = 11, heavy = false) => {
    const face = heavy ? bold : font, width = 504;
    const words = text.replace(/\t/g, "    ").split(/\s+/); let line = "";
    const draw = (value: string) => { if (y < 64) newPage(); page.drawText(value, { x: 54, y, size, font: face, color: rgb(.09, .14, .23) }); y -= size * 1.45; };
    for (let word of words) {
      if (line && face.widthOfTextAtSize(line + " " + word, size) > width) { draw(line); line = ""; }
      while (face.widthOfTextAtSize(word, size) > width) {
        let cut = Math.min(word.length, 80); while (cut > 1 && face.widthOfTextAtSize(word.slice(0, cut), size) > width) cut--;
        draw(word.slice(0, cut)); word = word.slice(cut);
      }
      line += (line ? " " : "") + word;
    }
    draw(line); y -= 5;
  };
  write(doc.title, 18, true); y -= 10;
  for (const line of paragraphs(doc)) write(line);
  const pages = pdf.getPages();
  pages.forEach((p, i) => { p.drawText("AURORA RH · INGENIO CON ALAS", { x: 54, y: 752, size: 9, font: bold, color: rgb(.14, .33, .65) }); p.drawText(`Página ${i + 1} de ${pages.length}`, { x: 54, y: 34, size: 9, font, color: rgb(.4, .44, .51) }); });
  return pdf.save();
}
