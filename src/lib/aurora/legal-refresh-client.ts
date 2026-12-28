import { createClient } from "@supabase/supabase-js";

export const LEGAL_REFRESH_INVOCATION_MS = 53_000;
export const LEGAL_REFRESH_IO_MS = 12_000;

type Limits = { invocationMs?: number; requestMs?: number; fetcher?: typeof fetch };

/** One private client per invocation; both request and response-body reads expire. */
export function createLegalRefreshClient(url: string, key: string, limits: Limits = {}) {
  const totalMs = Math.max(1, Math.min(limits.invocationMs ?? LEGAL_REFRESH_INVOCATION_MS, LEGAL_REFRESH_INVOCATION_MS));
  const requestMs = Math.max(1, Math.min(limits.requestMs ?? LEGAL_REFRESH_IO_MS, LEGAL_REFRESH_IO_MS));
  const deadline = Date.now() + totalMs;
  const fetcher = limits.fetcher || fetch;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { "x-aria-source": "aurora-legal-refresh" },
      fetch: (input, init) => {
        const remaining = deadline - Date.now();
        if (remaining <= 0) return Promise.reject(new Error("invocation_deadline"));
        const signals = [AbortSignal.timeout(Math.min(remaining, requestMs))];
        if (init?.signal) signals.push(init.signal);
        if (input instanceof Request) signals.push(input.signal);
        return fetcher(input, { ...init, signal: AbortSignal.any(signals) });
      },
    },
  });
}
