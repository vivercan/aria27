import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const root=resolve(process.cwd(),"public/comunicacion-jj");
const file=(p:string)=>readFileSync(resolve(root,p),"utf8");
describe("Timón Face: revista y datos canónicos",()=>{
  it("las ocho vistas cargan la misma paleta al final de sus estilos",()=>{
    for(const p of ["index","noticias","herramientas","skills","archivo","curso","ficha","lectura"]){
      const html=file(p+".html");
      expect(html).toContain("timon-unified.css");
      expect(html).toContain("Inteligencia sin anestes");
    }
  });
  it("conserva ediciones e identificadores únicos",()=>{
    const days=JSON.parse(file("ediciones.json")) as Array<{fecha:string;entradas:Array<{id:string}>}>;
    const keys=days.flatMap(d=>d.entradas.map(e=>d.fecha+":"+e.id));
    expect(new Set(keys).size).toBe(keys.length);
    const catalog=JSON.parse(file("catalogo.json")) as Array<{id:string}>;
    expect(new Set(catalog.map(e=>e.id)).size).toBe(catalog.length);
    expect(days.length).toBeGreaterThanOrEqual(16);
    expect(keys.length).toBeGreaterThanOrEqual(96);
    expect(catalog.length).toBeGreaterThanOrEqual(56);
  });
});
