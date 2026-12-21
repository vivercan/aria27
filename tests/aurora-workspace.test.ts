import { describe, expect, it } from "vitest";
import { documentHtml, emptyWorkspace, missingTemplateFields, renderTemplate, templateFields, templateSchema, workspaceSchema, workspaceVariables } from "@/lib/aurora/workspace";
import { TEMPLATE_BASES } from "@/lib/aurora/template-bases";
describe("Configuración y formatos de Aurora", () => {
  it("no inventa datos de empresa y rechaza metadatos asignados por el cliente", () => {
    expect(emptyWorkspace().legal_name).toBe("");
    expect(workspaceSchema.safeParse({ updated_by: "otra persona" }).success).toBe(false);
    expect(workspaceSchema.safeParse({ contact_email: "correo-invalido" }).success).toBe(false);
  });
  it("completa únicamente datos presentes en configuración y expediente", () => {
    const values = workspaceVariables({ ...emptyWorkspace(), legal_name: "Empresa de prueba" }, { full_name: "Persona de prueba", position: "Puesto registrado" });
    expect(values["empresa.nombre"]).toBe("Empresa de prueba");
    expect(values["persona.puesto"]).toBe("Puesto registrado");
    expect(values["empresa.rfc"]).toBe("");
  });
  it("mantiene visibles los campos faltantes y admite nombres de campo escritos por el usuario", () => {
    const body = "{{Nombre completo}} · {{empresa.nombre}} · {{ Nombre completo }}";
    expect(templateFields(body)).toEqual(["Nombre completo", "empresa.nombre"]);
    expect(missingTemplateFields(body, { "Nombre completo": "Ana" })).toEqual(["empresa.nombre"]);
    expect(renderTemplate(body, { "Nombre completo": "Ana" })).toBe("Ana · {{empresa.nombre}} · Ana");
  });
  it("no interpreta propiedades heredadas como datos ni reemplazos especiales", () => {
    expect(renderTemplate("{{constructor}}", {})).toBe("{{constructor}}");
    expect(renderTemplate("{{valor}}", { valor: "$& <texto>" })).toBe("$& <texto>");
  });
  it("exporta texto de documentos sin convertirlo en HTML activo", () => {
    const output = documentHtml("Documento", '</pre><script>alert(1)</script>', true);
    expect(output).not.toContain("<script>");
    expect(output).toContain("&lt;script&gt;");
    expect(output).toContain("BORRADOR");
  });
  it("exige revisión identificada y rechaza campos incompletos o enlaces activos", () => {
    const base = { name: "Formato", category: "personal", body: "{{persona.nombre}}" };
    expect(templateSchema.safeParse({ ...base, review_status: "revisado" }).success).toBe(false);
    expect(templateSchema.safeParse({ ...base, review_status: "revisado", reviewed_by: "Responsable", reviewed_on: "2026-12-20" }).success).toBe(true);
    expect(templateSchema.safeParse({ ...base, source_url: "javascript:alert(1)" }).success).toBe(false);
    expect(templateSchema.safeParse({ ...base, body: "{{nombre" }).success).toBe(false);
  });
  it("ofrece bases identificadas como borradores, con campos por completar", () => {
    expect(TEMPLATE_BASES).toHaveLength(36);
    expect(new Set(TEMPLATE_BASES.map(t=>t.id)).size).toBe(TEMPLATE_BASES.length);
    for (const base of TEMPLATE_BASES) {
      expect(base.review_status).toBe("borrador");
      expect(missingTemplateFields(base.body, {} ).length).toBeGreaterThan(0);
    }
  });
});
