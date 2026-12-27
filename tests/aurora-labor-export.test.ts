import { describe, expect, it } from "vitest";
import { overtimeDocument, overtimeInput } from "@/lib/aurora/labor";
import { exportPdf, exportWord } from "@/lib/aurora/export-document";
import { PDFDocument } from "pdf-lib";
describe("Overtime review artifact", () => {
  it("preserves the weekly input and transition-year breakdown in the report", () => {
    const report = overtimeDocument({ year: 2027, rate: 80, hours: 11, reference: "Semana sintética" });
    expect(report.body).toContain("9 horas al doble"); expect(report.body).toContain("2 horas al triple"); expect(report.body).toContain("$1920.00 MXN");
    expect(report.body).toContain("Semana sintética"); expect(report.draft).toBe(true);
    expect(report.source).toBe("https://dof.gob.mx/nota_detalle_popup.php?codigo=5786537");
  });
  it("creates readable PDF and Word containers from the reviewed input", async () => {
    const report = overtimeDocument({ year: 2030, rate: 100, hours: 14, reference: "" });
    expect((await PDFDocument.load(await exportPdf(report))).getPageCount()).toBeGreaterThan(0);
    expect((await exportWord(report)).subarray(0, 2).toString()).toBe("PK");
  });
  it("rejects unsupported years and unreasonable amounts", () => {
    expect(overtimeInput.safeParse({ year: 2025, rate: 10, hours: 2 }).success).toBe(false);
    expect(overtimeInput.safeParse({ year: 2027, rate: -1, hours: 2 }).success).toBe(false);
    expect(overtimeInput.safeParse({ year: 2027, rate: 10, hours: 169 }).success).toBe(false);
  });
});
