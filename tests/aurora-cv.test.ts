import { describe, expect, it } from "vitest";
import { extractCv, suggestCvFields } from "@/lib/aurora/cv";
import { connectionSchema } from "@/lib/aurora/connections";
import { leadSchema, professionalSearch } from "@/lib/aurora/sourcing";
describe("CV capture", () => {
  it("extracts only stated contact and professional sections, without mixing education into experience", () => {
    const cv = suggestCvFields("Currículum vitae\nNombre: María López Pérez\nCorreo: maria@example.invalid\nTeléfono: +52 449 000 0000\nCiudad: Aguascalientes\nPuesto: Analista\nExperiencia laboral\nAnalista 2023-2026\nEducación\nLicenciatura\nHabilidades\nExcel\nIdiomas\nEspañol", "cv.pdf");
    expect(cv).toMatchObject({ full_name: "María López Pérez", email: "maria@example.invalid", phone: "+52 449 000 0000", location: "Aguascalientes", desired_role: "Analista", experience: "Analista 2023-2026", skills: "Excel" });
  });
  it("leaves absent fields empty instead of deriving age, address or a phone from unrelated numbers", () => {
    expect(suggestCvFields("Currículum vitae\nPerfil profesional\nFolio 1234567890\nExperiencia\n2020-2026", "cv.txt")).toMatchObject({ full_name: "", phone: "", email: "", location: "", desired_role: "" });
  });
  it("rejects oversized and unsupported uploads before initializing document workers", async () => {
    await expect(extractCv(new File([new Uint8Array(4 * 1024 * 1024 + 1)], "huge.pdf"), () => {}, new AbortController().signal)).rejects.toThrow("4 MB");
    await expect(extractCv(new File(["script"], "bad.html"), () => {}, new AbortController().signal)).rejects.toThrow("PDF");
  });
});
describe("External discovery and documented connections", () => {
  it("uses encoded public professional search terms", () => {
    const links = professionalSearch('Analista "Senior"', "Aguascalientes", "Excel & SQL");
    expect(new URL(links.google).searchParams.get("q")).toBe("site:linkedin.com/in Analista  Senior Aguascalientes Excel & SQL");
  });
  it("rejects credential URLs and private contact fields in discovery leads", () => {
    expect(leadSchema.safeParse({ full_name: "Synthetic", source_url: "https://public.example/profile", email: "person@example.invalid" }).success).toBe(false);
    expect(leadSchema.safeParse({ full_name: "Synthetic", source_url: "https://user:password@example.com/profile" }).success).toBe(false);
    expect(leadSchema.safeParse({ full_name: "Synthetic", source_url: "javascript:alert(1)" }).success).toBe(false);
  });
  it("does not record a documented institution without an accountable person, date and evidence", () => {
    const base = { institution: "imss", responsible: "", reference: "", status: "documentado", checked_on: "" };
    expect(connectionSchema.safeParse(base).success).toBe(false);
    expect(connectionSchema.safeParse({ ...base, responsible: "Responsable de prueba", reference: "Acuse sintético", checked_on: "2026-12-27" }).success).toBe(true);
    expect(connectionSchema.safeParse({ ...base, status: "connected" }).success).toBe(false);
  });
});
