import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

const root = resolve(process.cwd(), "public/comunicacion-jj");
const file = (name: string) => readFileSync(resolve(root, name), "utf8");
const window: {
  TIMON_COVERS?: Record<string,{path:string;label:string}>;
  TimonIllustration?: (key:string,title:string,company?:string)=>string;
} = {};
runInNewContext(file("reader-covers.js"), { window });
runInNewContext(file("reader-illustration.js"), { window });
const covers = window.TIMON_COVERS!;
const illustration = window.TimonIllustration!;

describe("Timón Face: portadas individuales", () => {
  it("no reutiliza ningún archivo ni contenido binario entre notas distintas", () => {
    const entries = Object.entries(covers).filter(([key])=>!key.startsWith("herramienta:"));
    const paths = entries.map(([,cover])=>cover.path);
    const hashes = paths.map(path=>createHash("sha256").update(readFileSync(resolve(root,path))).digest("hex"));
    expect(new Set(paths).size).toBe(paths.length);
    expect(new Set(hashes).size).toBe(hashes.length);
  });
  it("cada revisión histórica tiene su propia portada física",()=> {
    const days=JSON.parse(file("ediciones.json")) as Array<{fecha:string,entradas:Array<{id:string}>}>;
    for(const day of days)for(const entry of day.entradas)
      expect(covers["revision:"+entry.id+":"+day.fecha]?.path).toBeTruthy();
  });
  it("cada ilustración sin captura refleja la noticia, incluida su identidad y asunto", () => {
    const a = illustration("noticia:a","Un agente revisa facturas","Herramienta A");
    const b = illustration("noticia:b","Un agente revisa archivos PDF","Herramienta B");
    expect(a).not.toBe(b);
    expect(a).toContain("Herramienta A");
    expect(b).toContain("Herramienta B");
    expect(a).toContain("facturas");
    expect(b).toContain("archivos PDF");
    expect(illustration("noticia:c","<script>alert(1)</script>")).not.toContain("<script>");
  });
  it("ninguna ilustración de la biblioteca incluye el rótulo editorial sobre el arte",()=>{
    const skills=JSON.parse(file("biblioteca.json")) as Array<{id:string,name:string,desc:string,author:string}>;
    for(const row of skills) {
      expect(illustration("skill:"+row.id,row.name+" · "+row.desc,row.author)).not.toMatch(/ilustración editorial/i);
    }
    expect(file("timon-unified.css")).not.toMatch(/content:\s*["']Ilustración editorial/i);
    expect(file("reader-covers.js")).toContain("Ilustración editorial"); // Conserva crédito original.
  });
  it("carga los recursos antes de renderizar en todas las vistas",()=>{
    for(const page of ["index.html","noticias.html","herramientas.html","ficha.html"]){
      const html=file(page);
      expect(html.indexOf("reader-covers.js")).toBeGreaterThan(0);
      expect(html.indexOf("reader-illustration.js")).toBeGreaterThan(0);
      expect(html.indexOf("reader-covers.js")).toBeLessThan(html.indexOf("reader-visual.js"));
      expect(html.indexOf("reader-illustration.js")).toBeLessThan(html.indexOf("reader-visual.js"));
    }
  });
});
