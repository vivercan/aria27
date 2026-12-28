import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import records from "../scripts/legal-load/manifests/template_catalog.json";
const mocks = vi.hoisted(() => ({ authorized: true, row: null as unknown, error: null as unknown,
  from: vi.fn(), download: vi.fn(), createSignedUrl: vi.fn(), rpc: vi.fn(), exportPdf: vi.fn(), exportWord: vi.fn(), filters: [] as unknown[] }));
vi.mock("@/lib/aurora/server", () => ({ requireAurora: async () => mocks.authorized ? { ok: true, email: "Aurora", workspace_id:"90000000-0000-4000-8000-000000000001", account_id:null } : { ok: false, res: Response.json({ error: "Login" }, { status: 401 }) }, json: (b: unknown, status = 200) => Response.json(b, { status }), dbError: () => Response.json({ error: "db" }, { status: 500 }) }));
vi.mock("@/lib/supabase-server", () => ({ getSupabaseAdmin: () => ({ from: mocks.from, rpc: mocks.rpc, storage: { from: () => ({ download: mocks.download, createSignedUrl: mocks.createSignedUrl }) } }) }));
vi.mock("@/lib/aurora/export-document", () => ({ exportPdf: mocks.exportPdf, exportWord: mocks.exportWord }));
import { GET as legal } from "../app/api/aurora/legal/route";
import { GET as download } from "../app/api/aurora/legal/download/route";
import { POST as exportTemplate } from "../app/api/aurora/templates/export/route";
const id = "10000000-0000-4000-8000-000000000001";
const request = (q: string) => new NextRequest("https://aurora.jjcrm27.com/api/aurora/legal?" + q);
const draft = records.find(r => r.source_type === "borrador" && r.format === "docx")!;
const exportRequest = (patch: object = {}) => new NextRequest("https://aurora.jjcrm27.com/api/aurora/templates/export", { method: "POST", body: JSON.stringify({ id: "archive:" + draft.id, updated_at: draft.content_hash, format: "pdf", values: {}, ...patch }) });
beforeEach(() => {
  vi.clearAllMocks(); mocks.authorized = true; mocks.row = null; mocks.error = null; mocks.filters = [];
  mocks.from.mockImplementation((table: string) => {
    mocks.filters.push(["table", table]);
    const result = () => Promise.resolve({ data: mocks.row, error: mocks.error, count: Array.isArray(mocks.row) ? mocks.row.length : 1 });
    const query = { select: () => query, eq: (k: string, v: unknown) => { mocks.filters.push([k, v]); return query; }, in: (k: string, v: unknown) => { mocks.filters.push([k, v]); return query; }, order: () => query, range: result, maybeSingle: result, then: (resolve: (x: unknown) => unknown) => result().then(resolve) };
    return query;
  });
  mocks.exportPdf.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
});
describe("API del archivo legal, sin operaciones reales", () => {
  it("incluye jurisdicciones históricas y nuevas al filtrar una entidad", async () => {
    mocks.row = [];
    expect((await legal(request("mode=documents&jurisdiction=MX-MIC"))).status).toBe(200);
    expect(mocks.filters).toContainEqual(["jurisdiction", ["MX-MIC", "MX-Michoacán"]]);
    expect((await legal(request("mode=documents&jurisdiction=MX-MEX"))).status).toBe(200);
    expect(mocks.filters).toContainEqual(["jurisdiction", ["MX-MEX", "MX-Estado de México", "MX-México"]]);
    expect((await legal(request("mode=authorities&entity=Estado%20de%20M%C3%A9xico"))).status).toBe(200);
    expect(mocks.filters).toContainEqual(["entity", ["México", "Estado de México"]]);
  });
  it("exige la sesión existente antes de consultar o descargar", async () => {
    mocks.authorized = false;
    expect((await legal(request("mode=documents"))).status).toBe(401);
    expect((await download(request("kind=document&id=" + id))).status).toBe(401);
    expect((await exportTemplate(exportRequest())).status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled(); expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });
  it("combina institución, tipo y entidad tanto en listado como búsqueda paginada", async () => {
    mocks.row=[];
    expect((await legal(request("mode=documents&jurisdiction=MX-MIC&institution=IMSS&document_type=manual&sort=publication"))).status).toBe(200);
    expect(mocks.filters).toContainEqual(["institution","IMSS"]);expect(mocks.filters).toContainEqual(["document_type","manual"]);expect(mocks.filters).toContainEqual(["jurisdiction",["MX-MIC","MX-Michoacán"]]);
    mocks.rpc.mockResolvedValue({data:[{record_id:id,kind:"documento",total:80}],error:null});
    const response=await legal(request("mode=search&q=RH&offset=36&jurisdiction=MX-MIC&institution=IMSS&document_type=manual&sort=publication"));
    expect(await response.json()).toMatchObject({total:80,next:72});
    expect(mocks.rpc).toHaveBeenCalledWith("aurora_legal_search_v2",{q:"RH",take:36,skip:36,jurisdictions:["MX-MIC","MX-Michoacán"],institution_filter:"IMSS",type_filter:"manual",sort_by:"publication"});
  });
  it("descarga un original conservado pendiente de OCR sin inventar un documento extraído",async()=>{
    const bytes="%PDF-SYNTHETIC",hash=createHash("sha256").update(bytes).digest("hex");
    mocks.row={storage_path:`legal-raw/originals/${hash.slice(0,2)}/${hash}.pdf`,content_hash:hash,title:"Synthetic scan"};
    mocks.download.mockResolvedValue({data:new Blob([bytes]),error:null});
    const response=await download(request("kind=source&id="+id));expect(response.status).toBe(200);expect(await response.text()).toBe(bytes);expect(mocks.filters).toContainEqual(["table","legal_refresh_sources"]);
    mocks.row={storage_path:null,content_hash:null,title:"Not yet archived"};expect((await download(request("kind=source&id="+id))).status).toBe(404);
  });
  it("rechaza consultas inválidas antes de acceder a datos", async () => {
    expect((await legal(request("mode=document&id=invalid"))).status).toBe(400);
    expect((await download(request("kind=document&id=" + id + "&path=../private"))).status).toBe(400);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("consulta texto completo mediante el RPC acotado y conserva los resultados", async () => {
    const hits = [{ kind: "articulo", title: "Artículo 162", source_url: "https://www.diputados.gob.mx/" }];
    mocks.rpc.mockResolvedValue({ data: hits, error: null });
    const r = await legal(request("mode=search&q=prima%20de%20antig%C3%BCedad"));
    expect((await r.json()).items).toEqual(hits);
    expect(mocks.rpc).toHaveBeenCalledWith("aurora_legal_search_v2", { q: "prima de antigüedad", take: 36, skip: 0, jurisdictions:null, institution_filter:null, type_filter:null, sort_by:"relevance" });
  });
  it("no descarga una ruta fuera del bucket direccionado por contenido", async () => {
    mocks.row = { storage_path: "documents/private.pdf", content_hash: "a".repeat(64), title: "Ley" };
    expect((await download(request("kind=document&id=" + id))).status).toBe(409);
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it("detecta modificación del archivo original antes de entregarlo", async () => {
    mocks.row = { storage_path: "legal-raw/originals/aa/" + "a".repeat(64) + ".pdf", content_hash: "a".repeat(64), title: "Ley" };
    mocks.download.mockResolvedValue({ data: new Blob(["alterado"]), error: null });
    expect((await download(request("kind=document&id=" + id))).status).toBe(409);
  });
  it("entrega bytes comprobados y obliga a descargar HTML sin ejecutarlo", async () => {
    const bytes = "<script>untrusted()</script>", hash = createHash("sha256").update(bytes).digest("hex");
    mocks.row = { storage_path: `legal-raw/originals/${hash.slice(0, 2)}/${hash}.html`, content_hash: hash, title: "Original" };
    mocks.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
    const r = await download(request("kind=document&id=" + id));
    expect(r.status).toBe(200); expect(await r.text()).toBe(bytes);
    expect(r.headers.get("Content-Type")).toBe("application/octet-stream");
    expect(r.headers.get("Content-Security-Policy")).toBe("sandbox");
    expect(r.headers.get("X-Content-SHA256")).toBe(hash); expect(r.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("exporta el cuerpo archivado como borrador e impide cambiar el token de versión", async () => {
    mocks.row = draft;
    expect((await exportTemplate(exportRequest({ updated_at: "obsolete" }))).status).toBe(409);
    expect(mocks.exportPdf).not.toHaveBeenCalled();
    expect((await exportTemplate(exportRequest())).status).toBe(200);
    expect(mocks.exportPdf.mock.calls[0][0].draft).toBe(true);
    expect(mocks.exportPdf.mock.calls[0][0].body).toBe(draft.body);
    expect(mocks.filters).toContainEqual(["source_type", "borrador"]);
    expect(mocks.filters).toContainEqual(["format", "docx"]);
  });
  it("entrega un PDF grande por enlace privado breve después de comprobar su hash", async () => {
    const bytes = new Uint8Array(5_000_000).fill(65), hash = createHash("sha256").update(bytes).digest("hex");
    const path = `originals/${hash.slice(0, 2)}/${hash}.pdf`;
    mocks.row = { storage_path: "legal-raw/" + path, content_hash: hash, title: "Guía de prevención" };
    mocks.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
    const signedUrl = "https://storage.example.test/private.pdf?token=test";
    mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl }, error: null });
    const response = await download(request("kind=document&id=" + id));
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(signedUrl);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Content-SHA256")).toBe(hash);
    expect(await response.text()).toBe("");
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(path, 60, { download: "Guia_de_prevencion.pdf" });
  });
  it("no firma el enlace de un original grande cuyo contenido cambió", async () => {
    mocks.row = { storage_path: "legal-raw/originals/aa/" + "a".repeat(64) + ".pdf", content_hash: "a".repeat(64), title: "Guía" };
    mocks.download.mockResolvedValue({ data: new Blob([new Uint8Array(5_000_000)]), error: null });
    expect((await download(request("kind=document&id=" + id))).status).toBe(409);
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });
  it("informa el fallo de firma sin entregar una respuesta grande truncada", async () => {
    const bytes = new Uint8Array(5_000_000), hash = createHash("sha256").update(bytes).digest("hex");
    mocks.row = { storage_path: `legal-raw/originals/${hash.slice(0, 2)}/${hash}.pdf`, content_hash: hash, title: "Guía" };
    mocks.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
    mocks.createSignedUrl.mockResolvedValue({ data: null, error: { message: "unavailable" } });
    expect((await download(request("kind=document&id=" + id))).status).toBe(503);
  });
});
