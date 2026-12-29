import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { executeOcrCommand, ocrCommand, validOcrSource } from "../src/lib/aurora/legal-ocr-worker";
const sourceId = "00000000-0000-4000-8000-000000000001";
const hash = "a".repeat(64);
const source = { id: sourceId, source_url: "https://www.imss.gob.mx/synthetic.pdf", title: "Synthetic",
  enabled: true, kind: "document", status: "retry", error_code: "original_archived_ocr_pending",
  last_original_hash: hash, last_original_storage_path: "legal-raw/originals/aa/" + hash + ".pdf",
  config: { pdf: true, required_text: ["Seguro social"] } };
const identity = { runKey: "github-ocr-1234-1", jti: "synthetic", trigger: "manual" as const };
const requestId = "00000000-0000-4000-8000-000000000002";
function fakeDb(result: unknown = {}) {
  const lookup = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(async () => ({ data: source, error: null })) };
  lookup.select.mockReturnValue(lookup); lookup.eq.mockReturnValue(lookup);
  const signed = vi.fn(async () => ({ data: { signedUrl: "https://synthetic.invalid/signed" }, error: null }));
  const db = { from: vi.fn(() => lookup), rpc: vi.fn(async (_name: string, _args: Record<string, unknown>) => ({ data: result, error: null })),
    storage: { from: vi.fn(() => ({ createSignedUrl: signed })) } };
  return { db, signed };
}
describe("closed official OCR command boundary", () => {
  it("does not accept arbitrary tables, paths, approval or credentials", () => {
    expect(ocrCommand.safeParse({ command: "next", request_id: requestId, table: "aurora_candidates" }).success).toBe(false);
    expect(ocrCommand.safeParse({ command: "rpc", request_id: requestId }).success).toBe(false);
    expect(ocrCommand.safeParse({ command: "complete", request_id: requestId, source_id: sourceId,
      content_hash: hash, full_text: "Texto", ocr: true, pages_ocr: [true], review_status: "revisado_abogado" }).success).toBe(false);
  });
  it("requires allowed official source and exact immutable path", () => {
    expect(validOcrSource(source)).toBe(true);
    expect(validOcrSource({ ...source, source_url: "https://example.invalid/a.pdf" })).toBe(false);
    expect(validOcrSource({ ...source, last_original_storage_path: "aurora-rh/private-cv.pdf" })).toBe(false);
    expect(validOcrSource({ ...source, enabled: false })).toBe(false);
    expect(validOcrSource({ ...source, config: { pdf: true, required_text: [] } })).toBe(false);
  });
  it("signs only a claimed legal-raw original for five minutes", async () => {
    const { db, signed } = fakeDb({ run_id: "synthetic", source });
    const result = await executeOcrCommand(db as unknown as SupabaseClient, identity, JSON.stringify({ command: "next", request_id: requestId }));
    expect(db.storage.from).toHaveBeenCalledWith("legal-raw");
    expect(signed).toHaveBeenCalledWith("originals/aa/" + hash + ".pdf", 300);
    expect(result.source).not.toHaveProperty("config");
    expect(JSON.stringify(result)).not.toContain("service_role");
  });
  it("rejects a nonlegal source before signing any URL", async () => {
    const { db, signed } = fakeDb({ source: { ...source, source_url: "https://evil.invalid/a.pdf" } });
    await expect(executeOcrCommand(db as unknown as SupabaseClient, identity, JSON.stringify({ command: "next", request_id: requestId }))).rejects.toThrow();
    expect(signed).not.toHaveBeenCalled();
  });
  it("derives quality server-side and keeps exact OCR page slices", async () => {
    const { db } = fakeDb();
    await executeOcrCommand(db as unknown as SupabaseClient, identity, JSON.stringify({ command: "complete", request_id: requestId,
      source_id: sourceId, content_hash: hash, full_text: "Seguro social\n\f\nPágina dos", ocr: true, pages_ocr: [false, true] }));
    const payload = db.rpc.mock.calls[0]?.[1] as unknown as { p_data: { pages: { text: string; ocr_applied: boolean }[]; quality: { flagged_pages: number[] } } };
    expect(payload.p_data.pages.map(page => page.text).join("\n\f\n")).toBe("Seguro social\n\f\nPágina dos");
    expect(payload.p_data.pages.map(page => page.ocr_applied)).toEqual([false, true]);
    expect(payload.p_data.quality.flagged_pages).toContain(2);
  });
  it("rejects identity or page-count mismatch before any mutation", async () => {
    const { db } = fakeDb();
    for (const fields of [{ full_text: "Otra institución", pages_ocr: [true] }, { full_text: "Seguro social", pages_ocr: [true, true] }]) {
      await expect(executeOcrCommand(db as unknown as SupabaseClient, identity, JSON.stringify({ command: "complete", request_id: requestId,
        source_id: sourceId, content_hash: hash, ocr: true, ...fields }))).rejects.toThrow("invalid_extraction");
    }
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
