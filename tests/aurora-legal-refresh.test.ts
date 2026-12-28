import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { diagnosePages, discoverOfficial, extractDigital, fetchOfficial, legalIdentity, officialUrl, runLegalRefresh, type RefreshSource } from "@/lib/aurora/legal-refresh";
import selected from "../scripts/legal-load/manifests/refresh-sources.json";
import { createLegalRefreshClient } from "@/lib/aurora/legal-refresh-client";
const url = "https://www.imss.gob.mx/synthetic.pdf";
const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const source = (): RefreshSource => ({ id: "synthetic-source", source_url: url, title: "SYNTHETIC MANUAL", kind: "document", config: { url, title: "SYNTHETIC MANUAL", required_text: ["SYNTHETIC MANUAL"], index_articles: false, pdf: true }, enabled: true, status: "pending", consecutive_failures: 0, next_attempt_at: null, last_checked_at: null });
const pdfBytes = async (blank = false, title = "SYNTHETIC MANUAL") => {
  const pdf = await PDFDocument.create(); const page = pdf.addPage();
  if (!blank) page.drawText(`${title}\nSynthetic workforce document for isolated testing.\nThis text validates extraction, archival integrity and durable retries.\nAll records are fictional and require human review.`, { x: 40, y: 700, size: 11, font: await pdf.embedFont(StandardFonts.Helvetica) });
  return pdf.save();
};
type Row = Record<string, unknown>;
afterEach(() => vi.unstubAllGlobals());

describe("official refresh boundaries", () => {
  it("rejects credentials, unreviewed hosts, ports and redirects", async () => {
    expect(officialUrl("https://www.imss.gob.mx@evil.example/a.pdf")).toBe(false);
    expect(officialUrl("https://www.imss.gob.mx:444/a.pdf")).toBe(false);
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { Location: "http://127.0.0.1/private" } }));
    await expect(fetchOfficial(url, true, Date.now() + 10_000, fetcher)).rejects.toThrow("source_not_allowed");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects HTML disguised as PDF and excessive content length", async () => {
    await expect(fetchOfficial(url, true, Date.now() + 10_000, vi.fn().mockResolvedValue(new Response("<html>wrong</html>")))).rejects.toThrow("not_a_pdf");
    await expect(fetchOfficial(url, true, Date.now() + 10_000, vi.fn().mockResolvedValue(new Response("x", { headers: { "Content-Length": String(20 * 1024 * 1024) } })))).rejects.toThrow("original_exceeds_runtime_limit");
  });
  it("uses the Python UUIDv5 identity", () => {
    expect(legalIdentity("https://www.python.org")).toBe("30709ed8-a35e-547c-8ef0-c6bf5e229681");
  });
  it("discovers only reviewed paths and canonicalizes spaces", () => {
    const index = { ...source(), source_url: "https://www.imss.gob.mx/", kind: "index" as const, config: { url, title: "index", rules: [{ hosts: ["www.imss.gob.mx"], path_pattern: "^/files/manual.*\\.pdf$", required_text: ["manual"], fallback_title: "Manual de trabajo" }] } };
    const known = [{ ...source(), source_url: "https://www.imss.gob.mx/files/manual nuevo.pdf" }];
    const rows = discoverOfficial(index, '<a href="/files/manual%20nuevo.pdf">Manual nuevo</a><a href="https://evil.example/manual.pdf">Bad</a>', known);
    expect(rows).toHaveLength(1); expect(rows[0].source_url).toBe(known[0].source_url);
  });
  it("cleans only derived margins and keeps operative clauses", () => {
    const text = Array.from({ length: 3 }, (_, i) => `CÁMARA DE DIPUTADOS\nArtículo 1.- Derecho conservado.\n${i}\n`).join("\n\f\n");
    const { quality, pages } = diagnosePages({ full_text: text, ocr: true, published_date: null, effective_date: null, last_amendment: null });
    expect(quality.search_text).not.toContain("CÁMARA DE DIPUTADOS"); expect(quality.search_text.match(/Artículo 1/g)).toHaveLength(3);
    expect(pages.map(page => page.text).join("\n\f\n")).toBe(text); expect(pages[0].ocr_applied).toBe(null);
  });
  it("extracts an actual synthetic PDF with the installed server parser", async () => {
    const pages = await extractDigital(await pdfBytes(), Date.now() + 10_000);
    expect(pages).toHaveLength(1); expect(pages[0]).toContain("SYNTHETIC MANUAL");
  });
});

/** Local simulator persists checkpoints and immutable rows across worker calls. */
class MemoryDb {
  tables: Record<string, Row[]> = { legal_documents: [], legal_sources: [], legal_document_quality: [], legal_refresh_events: [], legal_refresh_sources: [] };
  objects = new Map<string, Uint8Array>(); triggers: unknown[] = []; busy = false; run = 0; failQuality = false;
  transportStorage?: SupabaseClient["storage"];
  constructor(row = source()) {
    this.tables.legal_refresh_sources = [row as unknown as Row, ...[...selected.documents, ...selected.indexes].map(config => ({ source_url: config.url, enabled: false }))];
  }
  from(table: string) {
    const filters: ((row: Row) => boolean)[] = []; let limit = Infinity; let single = false; let incoming: Row[] | null = null; let conflict = "source_url,content_hash";
    const builder = {
      select: () => builder,
      eq: (field: string, value: unknown) => { filters.push(row => row[field] === value); return builder; },
      neq: (field: string, value: unknown) => { filters.push(row => row[field] !== value); return builder; },
      order: () => builder,
      limit: (count: number) => { limit = count; return builder; },
      maybeSingle: () => { single = true; return builder; },
      single: () => { single = true; return builder; },
      upsert: (rows: Row | Row[], options?: { onConflict?: string }) => { incoming = Array.isArray(rows) ? rows : [rows]; conflict = options?.onConflict || conflict; return builder; },
      then: (resolve: (value: { data: unknown; error: null }) => unknown) => {
        let data = this.tables[table];
        if (incoming) {
          const inserted: Row[] = [];
          for (const row of incoming) if (!data.some(old => conflict.split(",").every(key => old[key] === row[key]))) { data.push(structuredClone(row)); inserted.push(row); }
          data = inserted;
        } else data = data.filter(row => filters.every(test => test(row))).slice(0, limit);
        return Promise.resolve(resolve({ data: single ? data[0] || null : structuredClone(data), error: null }));
      },
    };
    return builder;
  }
  rpc = async (name: string, args: Row) => {
    if (name === "aurora_legal_refresh_begin") { this.triggers.push(args.p_trigger); return { data: this.busy ? { claimed: false, reason: "busy" } : { claimed: true, run_id: `run-${++this.run}` }, error: null }; }
    if (name === "aurora_legal_refresh_heartbeat" || name === "aurora_legal_refresh_finish") return { data: true, error: null };
    if (name === "aurora_legal_refresh_record") {
      this.tables.legal_refresh_events.push({ run_id: args.p_run_id, source_id: args.p_source_id, outcome: args.p_outcome, details: args.p_details, ...args });
      const item = this.tables.legal_refresh_sources.find(row => row.id === args.p_source_id)!;
      item.status = args.p_outcome; item.next_attempt_at = new Date(Date.now() + 86_400_000).toISOString();
      return { data: true, error: null };
    }
    if (name === "aurora_legal_write_quality") {
      if (this.failQuality) { this.failQuality = false; return { data: null, error: new Error("synthetic network loss") }; }
      this.tables.legal_document_quality.push({ id: args.p_document_id, source_content_hash: args.p_hash, ...(args.p_quality as Row) });
      return { data: (args.p_pages as unknown[]).length, error: null };
    }
    throw new Error(name);
  };
  storage = { from: () => ({
    upload: async (path: string, data: Uint8Array) => { if (!this.objects.has(path)) this.objects.set(path, Uint8Array.from(data)); return { data: {}, error: null }; },
    download: async (path: string) => ({ data: new Blob([Uint8Array.from(this.objects.get(path)!)]), error: null }),
  }) };
  client() { return { from: this.from.bind(this), rpc: this.rpc, storage: this.transportStorage || this.storage } as unknown as SupabaseClient; }
  dueAgain() { this.tables.legal_refresh_sources[0].next_attempt_at = null; }
}

describe("durable digital ingestion", () => {
  it("checkpoints a timed-out storage transfer and resumes without duplicate documents", async () => {
    const data = await pdfBytes(); const db = new MemoryDb(); let failUpload = true; let uploaded: Uint8Array | null = null;
    const storageFetch: typeof fetch = async (_input, init) => {
      if (init?.method === "POST") {
        if (failUpload) {
          failUpload = false;
          return new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }));
        }
        uploaded = new Uint8Array(await new Response(init.body).arrayBuffer());
        return new Response('{"Key":"synthetic"}', { headers: { "Content-Type": "application/json" } });
      }
      return uploaded ? new Response(Uint8Array.from(uploaded)) : new Response('{"message":"not found"}', { status: 404, headers: { "Content-Type": "application/json" } });
    };
    const transport = () => createLegalRefreshClient("https://synthetic.supabase.co", "synthetic-key", { invocationMs: 5000, requestMs: 30, fetcher: storageFetch }).storage;
    db.transportStorage = transport(); vi.stubGlobal("fetch", vi.fn(async () => new Response(Uint8Array.from(data))));
    const interrupted = await runLegalRefresh(db.client(), { limit: 1, trigger: "manual" });
    expect(interrupted.summary?.retry).toBe(1); expect(db.tables.legal_refresh_events[0].p_error_code).toBe("archive_transport_failure");
    expect(db.tables.legal_documents).toHaveLength(0); db.dueAgain(); db.transportStorage = transport();
    expect((await runLegalRefresh(db.client(), { limit: 1, trigger: "manual" })).summary?.imported).toBe(1);
    expect(db.tables.legal_documents).toHaveLength(1); expect(hash(uploaded!)).toBe(hash(data)); db.dueAgain();
    expect((await runLegalRefresh(db.client(), { limit: 1, trigger: "manual" })).summary?.unchanged).toBe(1);
    expect(db.tables.legal_documents).toHaveLength(1);
  });
  it("records manual verification separately from a scheduler run", async () => {
    const data = await pdfBytes(); const db = new MemoryDb();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(Uint8Array.from(data))));
    await runLegalRefresh(db.client(), { limit: 1, trigger: "manual" }); expect(db.triggers).toEqual(["manual"]);
  });
  it("rejects a different digital document before uploading", async () => {
    const data = await pdfBytes(false, "UNRELATED DOCUMENT"); const db = new MemoryDb();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(Uint8Array.from(data))));
    expect((await runLegalRefresh(db.client(), { limit: 1 })).summary?.blocked).toBe(1);
    expect(db.tables.legal_refresh_events[0].p_error_code).toBe("document_identity_mismatch");
    expect(db.objects.size).toBe(0); expect(db.tables.legal_documents).toHaveLength(0);
  });
  it("keeps prior human-reviewed versions when official bytes change", async () => {
    let data = await pdfBytes(); const db = new MemoryDb();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(Uint8Array.from(data))));
    await runLegalRefresh(db.client(), { limit: 1 }); db.tables.legal_documents[0].review_status = "revisado_abogado";
    const original = structuredClone(db.tables.legal_documents[0]); data = await pdfBytes(false, "SYNTHETIC MANUAL REVISION 2"); db.dueAgain();
    expect((await runLegalRefresh(db.client(), { limit: 1 })).summary?.imported).toBe(1);
    expect(db.tables.legal_documents).toHaveLength(2); expect(db.tables.legal_documents[0]).toEqual(original);
    expect(db.tables.legal_documents[1].review_status).toBe("no_revisado"); expect(db.objects.size).toBe(2);
  });
  it("archives a synthetic original, verifies bytes and replays preserving review", async () => {
    const data = await pdfBytes(); const db = new MemoryDb(); vi.stubGlobal("fetch", vi.fn(async () => new Response(Uint8Array.from(data))));
    const first = await runLegalRefresh(db.client(), { limit: 1 }); expect(first.summary?.imported).toBe(1);
    expect(db.tables.legal_documents).toHaveLength(1); expect(db.objects.size).toBe(1);
    expect(hash([...db.objects.values()][0])).toBe(hash(data));
    db.tables.legal_documents[0].review_status = "revisado_abogado"; db.tables.legal_documents[0].notes = "Human decision";
    const before = structuredClone(db.tables.legal_documents); db.dueAgain();
    const second = await runLegalRefresh(db.client(), { limit: 1 }); expect(second.summary?.unchanged).toBe(1);
    expect(db.tables.legal_documents).toEqual(before); expect(db.objects.size).toBe(1);
  });
  it("resumes after document insertion but before quality checkpoint", async () => {
    const data = await pdfBytes(); const db = new MemoryDb(); db.failQuality = true;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(Uint8Array.from(data))));
    expect((await runLegalRefresh(db.client(), { limit: 1 })).summary?.retry).toBe(1);
    expect(db.tables.legal_documents).toHaveLength(1); db.dueAgain();
    expect((await runLegalRefresh(db.client(), { limit: 1 })).summary?.unchanged).toBe(1);
    expect(db.tables.legal_document_quality).toHaveLength(1); expect(db.tables.legal_documents).toHaveLength(1);
  });
  it("preserves scanned originals without an immutable empty document", async () => {
    const data = await pdfBytes(true); const db = new MemoryDb(); vi.stubGlobal("fetch", vi.fn(async () => new Response(Uint8Array.from(data))));
    const result = await runLegalRefresh(db.client(), { limit: 1 }); expect(result.summary?.retry).toBe(1);
    expect(db.tables.legal_documents).toHaveLength(0); expect(db.objects.size).toBe(1);
    expect(db.tables.legal_refresh_events[0].p_error_code).toBe("original_archived_ocr_pending");
    expect((await runLegalRefresh(db.client(), { limit: 1 })).summary?.processed).toBe(0);
  });
  it("does no work while another owner holds the lease", async () => {
    const db = new MemoryDb(); db.busy = true; const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect((await runLegalRefresh(db.client())).status).toBe("skipped"); expect(fetcher).not.toHaveBeenCalled();
  });
});
