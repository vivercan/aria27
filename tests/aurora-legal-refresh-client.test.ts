import { describe, expect, it, vi } from "vitest";
import { createLegalRefreshClient } from "@/lib/aurora/legal-refresh-client";

const url = "https://synthetic.supabase.co";
const key = "synthetic-test-key";
const stalledFetch: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
  const signal = init?.signal;
  if (!signal) { reject(new Error("missing_abort_signal")); return; }
  if (signal.aborted) { reject(signal.reason); return; }
  signal.addEventListener("abort", () => reject(signal.reason), { once: true });
});

describe("bounded legal refresh transport", () => {
  it("aborts a stalled RPC and allows a later checkpoint in the same invocation", async () => {
    let requests = 0;
    const fetcher: typeof fetch = (input, init) => ++requests === 1 ? stalledFetch(input, init) : Promise.resolve(new Response("true", { headers: { "Content-Type": "application/json" } }));
    const db = createLegalRefreshClient(url, key, { invocationMs: 2000, requestMs: 25, fetcher });
    const failed = await db.rpc("aurora_legal_refresh_heartbeat", {}); expect(failed.error).toBeTruthy();
    const checkpoint = await db.rpc("aurora_legal_refresh_record", {}); expect(checkpoint.error).toBe(null); expect(checkpoint.data).toBe(true);
    expect(requests).toBe(2);
  });

  it("caps total invocation time and refuses further network calls after it expires", async () => {
    const fetcher = vi.fn(stalledFetch);
    const db = createLegalRefreshClient(url, key, { invocationMs: 120, requestMs: 1000, fetcher });
    expect((await db.rpc("aurora_legal_refresh_begin", {})).error).toBeTruthy();
    expect((await db.rpc("aurora_legal_refresh_begin", {})).error).toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("aborts a stalled storage request", async () => {
    const db = createLegalRefreshClient(url, key, { invocationMs: 2000, requestMs: 25, fetcher: stalledFetch });
    const result = await db.storage.from("legal-raw").download("synthetic.pdf");
    expect(result.error).toBeTruthy(); expect(result.data).toBe(null);
  });

  it("also bounds storage response-body reads after headers have arrived", async () => {
    const fetcher: typeof fetch = async (_input, init) => new Response(new ReadableStream({
      start(controller) { init?.signal?.addEventListener("abort", () => controller.error(init.signal?.reason), { once: true }); },
    }), { headers: { "Content-Type": "application/pdf" } });
    const db = createLegalRefreshClient(url, key, { invocationMs: 2000, requestMs: 25, fetcher });
    await expect(db.storage.from("legal-raw").download("synthetic.pdf")).rejects.toThrow(/timeout/i);
  });

  it("preserves an explicit caller cancellation", async () => {
    const db = createLegalRefreshClient(url, key, { invocationMs: 2000, requestMs: 1000, fetcher: stalledFetch });
    const controller = new AbortController(); controller.abort(new Error("synthetic_cancelled"));
    const result = await db.from("legal_refresh_sources").select("id").abortSignal(controller.signal);
    expect(result.error).toBeTruthy();
  });
});
