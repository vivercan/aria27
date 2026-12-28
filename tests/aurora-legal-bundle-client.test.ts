import {createHash} from "node:crypto";
import {beforeEach,afterEach,it,expect,vi} from "vitest";
import {unzipSync,strFromU8} from "fflate";
const mocks=vi.hoisted(()=>({request:vi.fn()}));
vi.mock("@/lib/aurora/client",()=>({auroraRequest:mocks.request}));
import {downloadLegalBundle,type BundleManifest} from "@/lib/aurora/legal-bundle-client";
const first="10000000-0000-4000-8000-000000000001",second="10000000-0000-4000-8000-000000000002";
const original=new TextEncoder().encode("%PDF-SYNTHETIC");const hash=createHash("sha256").update(original).digest("hex");
const manifest:BundleManifest={max_total_bytes:100000,max_file_bytes:100000,items:[first,second].map((id,i)=>({id,title:"Synthetic "+i,source_url:"https://example.gob.mx/synthetic.pdf",fetched_at:"2026-01-01",content_hash:hash,review_status:"no_revisado",filename:"Synthetic_"+i+".pdf",download_url:"/api/aurora/legal/download?kind=document&id="+id}))};
const click=vi.fn();let blob:Blob|undefined;
beforeEach(()=>{vi.clearAllMocks();vi.useFakeTimers();blob=undefined;mocks.request.mockResolvedValue(manifest);vi.stubGlobal("fetch",vi.fn().mockImplementation(()=>Promise.resolve(new Response(original))));vi.stubGlobal("document",{createElement:()=>({click,href:"",download:""})});vi.spyOn(URL,"createObjectURL").mockImplementation(file=>{blob=file as Blob;return "blob:synthetic";});vi.spyOn(URL,"revokeObjectURL").mockImplementation(()=>undefined);});
afterEach(()=>{vi.runAllTimers();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();});
it("empaqueta originales comprobados con índice que apunta a cada ruta exacta del ZIP",async()=>{
 const result=await downloadLegalBundle([first,second],vi.fn(),new AbortController().signal);expect(result.documents).toBe(2);expect(click).toHaveBeenCalledOnce();
 const files=unzipSync(new Uint8Array(await blob!.arrayBuffer()));const index=JSON.parse(strFromU8(files["INDICE.json"]));
 for(const entry of index.files){expect(files[entry.filename]).toEqual(original);expect(createHash("sha256").update(files[entry.filename]).digest("hex")).toBe(entry.content_hash);}expect(index.files[0].filename).toBe("originales/01_Synthetic_0.pdf");
});
it("no entrega un paquete parcial cuando el segundo original cambia",async()=>{
 vi.mocked(fetch).mockResolvedValueOnce(new Response(original)).mockResolvedValueOnce(new Response("altered"));await expect(downloadLegalBundle([first,second],vi.fn(),new AbortController().signal)).rejects.toThrow("huella");expect(click).not.toHaveBeenCalled();expect(URL.createObjectURL).not.toHaveBeenCalled();
});
it("respeta cancelación y límites sin crear ZIP",async()=>{
 const c=new AbortController();c.abort();await expect(downloadLegalBundle([first],vi.fn(),c.signal)).rejects.toThrow("cancelada");expect(click).not.toHaveBeenCalled();
 mocks.request.mockResolvedValue({...manifest,max_total_bytes:2});await expect(downloadLegalBundle([first,second],vi.fn(),new AbortController().signal)).rejects.toThrow("límite");expect(click).not.toHaveBeenCalled();
});
