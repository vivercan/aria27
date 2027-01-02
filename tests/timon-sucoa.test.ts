import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const src = "public/comunicacion-jj";
const read = (path:string) => readFileSync(path, "utf8");
type Skill = {id:string,review?:string,scope?:string,checks?:[string,boolean][],platforms?:string[],
  estudio?:{imagen?:string,clips?:string[][],tutoriales?:string[][]}};
const html = (s:string) => s.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");

describe("Timón Face · SUCOA",()=>{
  it("conserva las pruebas y licencias al compartir, con rutas únicas y vigencia editorial",()=>{
    const out=mkdtempSync(join(tmpdir(),"timon-sucoa-"));
    try{
      const start=Date.now();
      execFileSync(process.execPath,["scripts/timon-build.mjs",src,out]);
      const end=Date.now();
      const skills: Skill[]=["diseno","biblioteca"].flatMap(n=>JSON.parse(read(join(src,n+".json"))));
      const urls=Array.from(read(join(out,"sitemap.xml")).matchAll(/<loc>(.*?)<\/loc>/g),m=>m[1]);
      const unique=new Set(urls);
      expect(unique.size).toBe(urls.length);
      const packs=new Map<string,{sha256:string,zip:string,licencia:string}>();
      for(const p of JSON.parse(read(join(src,"paquetes.json"))))packs.set(p.id,p);
      for(const row of skills){
        const url="https://timonface.com/skills/"+row.id;
        expect(unique.has(url),row.id).toBe(true);
        const page=read(join(out,"skills",row.id+".html"));
        expect(page).toContain('rel="canonical" href="'+url+'"');
        const article=page.match(/<article [^>]*>([\s\S]*?)<\/article>/)?.[1]||"";
        for(const value of [row.review,row.scope,...(row.platforms||[]),...(row.checks||[]).map(c=>c[0])]){
          if(value)expect(article,row.id).toContain(html(value));
        }
        if(row.estudio?.imagen)expect(article).toContain("medios/"+row.estudio.imagen);
        if(row.id==="constraint-driven-development")expect(article).toContain("medios/control-pruebas.svg");
        for(const [id] of row.estudio?.clips||[])expect(article).toContain(id+".mp4");
        for(const [id] of row.estudio?.tutoriales||[])expect(article).toContain("watch?v="+id);
        const pack=packs.get(row.id);
        if(pack){
          expect(article).toContain(pack.sha256);
          expect(article).toContain(html(pack.licencia));
          expect(article).toContain('href="'+pack.zip+'"');
        }else expect(article).not.toContain(" download ");
      }
      const recent=read(join(out,"sitemap-news.xml"));
      for(const [,date] of recent.matchAll(/<news:publication_date>(.*?)<\/news:publication_date>/g)){
        const time=Date.parse(date);
        expect(time).toBeLessThanOrEqual(end);
        expect(time).toBeGreaterThan(start-172800000);
      }
    } finally {rmSync(out,{recursive:true,force:true})}
  },30000);
});
