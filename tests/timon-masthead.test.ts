import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const root = resolve(process.cwd(), "public/comunicacion-jj");
const pages = ["index.html","noticias.html","herramientas.html","ficha.html","skills.html","curso.html","archivo.html","lectura.html"];
describe("Identidad Timón Face · JJ27",()=>{
  it("conserva una sola marca y el eslogan exacto en cada encabezado",()=>{
    for(const page of pages){
      const html=readFileSync(resolve(root,page),"utf8");
      const header=html.match(/<header\b[\s\S]*?<\/header>/)?.[0] ?? "";
      expect(header).toContain('class="timon-main">TIMÓN FACE');
      expect(header).toContain('class="timon-jj">JJ27');
      expect(header).toContain('Inteligencia sin anestes<span class="timon-accent">IA</span>');
      expect(header).not.toContain("TIMONFX27");
      expect(header.match(/class="timon-wordmark"/g)).toHaveLength(1);
      expect(html).toContain("timon-masthead.css?v=jj27-1");
    }
  });
});
