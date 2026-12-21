import {describe,it,expect} from "vitest";
import {matchesLegalQuery} from "@/lib/aurora/legal-navigation";
import snapshot from "@/lib/aurora/knowledge-snapshot.json";
import {TEMPLATE_BASES} from "@/lib/aurora/template-bases";
import {templateSchema,templateFields} from "@/lib/aurora/workspace";
describe("Consulta práctica de RH",()=>{
 it("encuentra la ley laboral al buscar vacaciones o contrato",()=>{for(const q of ["vacaciones","contrato","contratación"]){const found=snapshot.entries.filter(e=>matchesLegalQuery(e.title,q));expect(found.some(e=>e.title.toLowerCase()==="ley federal del trabajo")).toBe(true);}});
 it("ubica la ley de privacidad al buscar huella",()=>{expect(snapshot.entries.filter(e=>matchesLegalQuery(e.title,"huella")).some(e=>e.title.includes("Datos Personales en Posesión de los Particulares"))).toBe(true);});
 it("no presenta un contrato temporal como indeterminado y mantiene sus condiciones",()=>{for(const key of ["contrato-determinado","contrato-obra"]){const t=TEMPLATE_BASES.find(t=>t.base_key===key)!;expect(t.body).not.toContain("relación por tiempo indeterminado");expect(t.body).toContain("Salario, monto y forma");expect(t.body).toContain("Beneficiarios");expect(t.review_status).toBe("borrador");}});
 it("admite todas las bases y conserva sus campos pendientes y notas de alcance",()=>{for(const t of TEMPLATE_BASES){expect(templateSchema.safeParse(Object.fromEntries(Object.entries(t).filter(([k])=>!["id","updated_at"].includes(k)))).success).toBe(true);expect(templateFields(t.body).length).toBeGreaterThan(0);expect(t.notes.length).toBeGreaterThan(20);}});
});
