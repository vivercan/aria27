import {createHash} from "node:crypto";
import {describe,it,expect,vi} from "vitest";
import {literalDiff,highlightedParts,parseLegalLink,legalLink,documentHeadings,boundedBytes,verifyBytes,bundleInput,reviewInput,favoriteInput,safeArchiveName} from "@/lib/aurora/legal-workbench";
const id="10000000-0000-4000-8000-000000000001";
describe("Comparación literal y navegación documental",()=>{
 it.each([["",""],["\n",""],["uno\ndos\n","uno\ntres\ndos\n"],["Árbol\r\nrepetido\nrepetido\n","árbol\r\nrepetido\n"],["texto sin salto final","texto\nsin salto final"]])("reconstruye ambas versiones sin normalizar caracteres",(before,after)=>{
  const result=literalDiff(before,after);expect(result.filter(x=>x.kind!=="added").map(x=>x.text).join("")).toBe(before);expect(result.filter(x=>x.kind!=="removed").map(x=>x.text).join("")).toBe(after);
 });
 it("acota el comparador y conserva documentos de miles de líneas con duplicados",()=>{
  const before=Array.from({length:2000},(_,i)=>`Artículo ${i%50}\n`).join("");const after="Inicio\n"+before.split("\n").reverse().join("\n")+"Fin";
  const result=literalDiff(before,after);expect(result.filter(x=>x.kind!=="added").map(x=>x.text).join("")).toBe(before);expect(result.filter(x=>x.kind!=="removed").map(x=>x.text).join("")).toBe(after);
 });
 it("resalta texto sin convertir HTML de una fuente en etiquetas activas",()=>{
  const input='<script>alert("vacaciones")</script> y ⟦texto literal⟧';const result=highlightedParts(input,"vacaciones");expect(result.map(x=>x.text).join("")).toBe(input);expect(result.find(x=>x.hit)?.text).toBe("vacaciones");
  expect(highlightedParts("antes ⟦vacaciones⟧ después","",true)).toEqual([{text:"antes ",hit:false},{text:"vacaciones",hit:true},{text:" después",hit:false}]);
 });
 it("valida enlaces internos sin aceptar rutas o identificadores arbitrarios",()=>{
  expect(parseLegalLink(legalLink("document",id,18).split("?")[1])).toEqual({mode:"document",id,page:18});expect(parseLegalLink("?legal=admin&id="+id)).toBeNull();expect(parseLegalLink("?legal=document&id=../../private")).toBeNull();expect(parseLegalLink("?legal=article&id="+id+"&page=-1")?.page).toBe(1);
 });
 it("detecta apartados más allá del comienzo de página sin alterar el texto",()=>{
  const text="Texto introductorio. ".repeat(50)+"\nCAPÍTULO II\n2. Seguridad y salud\nTexto normal";expect(documentHeadings(text)).toEqual(["CAPÍTULO II","2. Seguridad y salud"]);
 });
 it("los cuerpos estrictos impiden imponer empresa, identidad o aprobación jurídica",()=>{
  expect(favoriteInput.safeParse({document_id:id,favorite:true,principal_key:"otro"}).success).toBe(false);expect(bundleInput.safeParse({ids:[id,id]}).success).toBe(false);expect(reviewInput.safeParse({document_id:id,status:"revisado_abogado"}).success).toBe(false);expect(reviewInput.safeParse({document_id:id,status:"en_revision",responsible:""}).success).toBe(false);
 });
});
describe("Integridad de originales antes del ZIP o visor",()=>{
 it("comprueba los bytes completos y rechaza una huella distinta",async()=>{
  const bytes=new TextEncoder().encode("original sintético");const hash=createHash("sha256").update(bytes).digest("hex");await expect(verifyBytes(bytes,hash)).resolves.toBeUndefined();await expect(verifyBytes(bytes,"0".repeat(64))).rejects.toThrow("huella");
 });
 it("cancela una descarga que excede el límite aunque no anuncie Content-Length",async()=>{
  const cancel=vi.fn();const body=new ReadableStream<Uint8Array>({start(controller){controller.enqueue(new Uint8Array(4));controller.enqueue(new Uint8Array(4));},cancel});await expect(boundedBytes(new Response(body),6)).rejects.toThrow("límite");expect(cancel).toHaveBeenCalled();
 });
 it("conserva exactamente los fragmentos descargados y rechaza errores HTTP",async()=>{
  expect(await boundedBytes(new Response(new Uint8Array([0,255,17,35])),4)).toEqual(new Uint8Array([0,255,17,35]));await expect(boundedBytes(new Response("no",{status:503}),4)).rejects.toThrow("503");
 });
 it("no permite rutas provenientes del título dentro del ZIP",()=>{expect(safeArchiveName("../../FÓRMATO <script> / prueba",id,"pdf")).toBe("_FORMATO_script_prueba_10000000.pdf");});
});
