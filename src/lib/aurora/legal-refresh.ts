import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { load } from "cheerio";
import hosts from "../../../scripts/legal-load/manifests/allowed-hosts.json";
import selected from "../../../scripts/legal-load/manifests/refresh-sources.json";
import { completeDeclaredMetadata } from "./legal-metadata";

const PAGE_BREAK = "\n\f\n";
const MAX_BYTES = 16 * 1024 * 1024;
const NOTE = "Versión capturada automáticamente desde una fuente oficial. Un cambio de archivo no acredita reforma ni vigencia. Contenido pendiente de revisión humana; originales anteriores conservados.";
const digest = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

type Rule = { hosts: string[]; path_pattern: string; label_pattern?: string; required_text: string[]; type?: string; title_prefix?: string; fallback_title: string };
export type SourceConfig = { url: string; title: string; agency?: string; jurisdiction?: string; type?: string; pdf?: boolean; index_articles?: boolean; required_text?: string[]; discovery_url?: string; rules?: Rule[] };
export type RefreshSource = { id: string; source_url: string; title: string; kind: "document" | "index"; config: SourceConfig; enabled: boolean; status: string; consecutive_failures: number; next_attempt_at: string | null; last_checked_at: string | null; last_original_hash?: string | null; last_original_storage_path?: string | null; error_code?: string | null };
type Document = { id: string; source_id: string; source_url: string; content_hash: string; full_text: string; title: string; storage_path: string; fetched_at: string; jurisdiction: string; ocr: boolean; review_status: string; published_date: string | null; effective_date: string | null; last_amendment: string | null };
type Issue = { code: string; detail?: string };
type Page = { page_number: number; text: string; search_text: string; characters: number; ocr_applied: boolean | null; issues: Issue[] };
type Quality = { search_text: string; pages_count: number; flagged_pages: number[]; missing_metadata: string[]; issues: Issue[]; analyzer_version: number };
type Outcome = "imported" | "unchanged" | "index_checked" | "retry" | "blocked";
type Result = { outcome: Outcome; document?: Document; hash?: string; details: Record<string, unknown>; error_code?: string };

class RefreshError extends Error {
  constructor(public code: string, public retry = false) { super(code); }
}
async function checked<T>(request: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const result = await request;
  if (result.error) throw new RefreshError("archive_transport_failure", true);
  return result.data as T;
}

/** Same UUIDv5 identities as the immutable Python archive. */
export function legalIdentity(name: string): string {
  const namespace = Buffer.from("6ba7b8119dad11d180b400c04fd430c8", "hex");
  const bytes = createHash("sha1").update(namespace).update(name).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 80; bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function officialUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && !url.hash && (!url.port || ["80", "443"].includes(url.port)) && hosts.includes(url.hostname);
  } catch { return false; }
}
function comparable(value: string) {
  const url = new URL(value); return `${url.protocol}//${url.host}${decodeURIComponent(url.pathname)}${url.search}`;
}
function registry(config: SourceConfig, kind: "document" | "index") {
  return { id: legalIdentity(`legal_refresh_sources|${config.url}`), source_url: config.url, title: config.title, agency: config.agency || "", jurisdiction: config.jurisdiction || "MX", kind, config, origin_url: config.discovery_url || null, enabled: true };
}

export async function fetchOfficial(value: string, pdf: boolean, deadline: number, fetcher: typeof fetch = fetch) {
  let target = value;
  for (let redirects = 0; redirects < 7; redirects += 1) {
    if (!officialUrl(target)) throw new RefreshError("source_not_allowed");
    if (Date.now() + 500 >= deadline) throw new RefreshError("runtime_budget", true);
    let response: Response;
    try {
      response = await fetcher(target, { redirect: "manual", cache: "no-store", headers: { "User-Agent": "AuroraRH-LegalArchive/2 (+https://aurora.jjcrm27.com)" }, signal: AbortSignal.timeout(Math.max(1, Math.min(12_000, deadline - Date.now() - 300))) });
    } catch { throw new RefreshError("source_transport_failure", true); }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location"); await response.body?.cancel();
      if (!location) throw new RefreshError("redirect_without_location");
      target = new URL(location, target).toString(); continue;
    }
    if (!response.ok) { await response.body?.cancel(); throw new RefreshError(`source_http_${response.status}`, [408, 429, 500, 502, 503, 504].includes(response.status)); }
    if (Number(response.headers.get("content-length") || 0) > MAX_BYTES) { await response.body?.cancel(); throw new RefreshError("original_exceeds_runtime_limit", true); }
    const reader = response.body?.getReader();
    if (!reader) throw new RefreshError("empty_original");
    const chunks: Uint8Array[] = []; let bytes = 0;
    try {
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > MAX_BYTES) throw new RefreshError("original_exceeds_runtime_limit", true);
        if (Date.now() >= deadline - 300) throw new RefreshError("runtime_budget", true);
        chunks.push(chunk.value);
      }
    } catch (error) {
      await reader.cancel().catch(() => undefined);
      if (error instanceof RefreshError) throw error;
      throw new RefreshError("source_transport_failure", true);
    }
    const data = Buffer.concat(chunks);
    if (!data.length) throw new RefreshError("empty_original");
    if (pdf && data.subarray(0, 5).toString() !== "%PDF-") throw new RefreshError("not_a_pdf");
    if (!pdf && /<title>[^<]*(?:access denied|captcha|just a moment)/i.test(data.toString("utf8", 0, 8000))) throw new RefreshError("source_access_challenge", true);
    return { data, hash: digest(data), checked_at: new Date().toISOString(), status_code: response.status, resolved_url: target };
  }
  throw new RefreshError("redirect_limit");
}

export function discoverOfficial(index: RefreshSource, html: string, known: RefreshSource[]) {
  const $ = load(html); const rows = new Map<string, ReturnType<typeof registry>>();
  const canonical = new Map(known.map(source => [comparable(source.source_url), source.source_url]));
  $("a[href]").each((_i, element) => {
    let url: URL;
    try { url = new URL($(element).attr("href") || "", index.source_url); url.hash = ""; } catch { return; }
    if (!officialUrl(url.toString()) || url.search || !decodeURIComponent(url.pathname).toLowerCase().endsWith(".pdf")) return;
    let label = $(element).text().replace(/\s+/g, " ").trim();
    if (/^(?:descarga|descargar|pdf)$/i.test(label)) label = $(element).closest("div.row,tr").text().replace(/\s+/g, " ").trim().replace(/ Descarga$/, "");
    for (const rule of index.config.rules || []) {
      if (!rule.hosts.includes(url.hostname) || !new RegExp(rule.path_pattern, "i").test(decodeURIComponent(url.pathname))) continue;
      if (rule.label_pattern && !new RegExp(rule.label_pattern, "i").test(label)) continue;
      const sourceUrl = canonical.get(comparable(url.toString())) || url.toString();
      const config: SourceConfig = { url: sourceUrl, title: ((rule.title_prefix || "") + (label.length >= 8 ? label : rule.fallback_title)).slice(0, 240), agency: index.config.agency, jurisdiction: index.config.jurisdiction || "MX", type: rule.type || "guia_oficial", pdf: true, index_articles: false, required_text: rule.required_text, discovery_url: index.source_url };
      rows.set(sourceUrl, registry(config, "document")); break;
    }
  });
  if (!rows.size) throw new RefreshError("index_layout_changed");
  if (rows.size > 300) throw new RefreshError("discovery_limit");
  return [...rows.values()];
}

/** Derived search text only. The literal extraction and PDF are untouched. */
export function diagnosePages(document: Pick<Document, "full_text" | "ocr" | "published_date" | "effective_date" | "last_amendment">): { quality: Quality; pages: Page[] } {
  const literals = document.full_text.split(PAGE_BREAK);
  if (!literals.length || literals.length > 1500) throw new RefreshError("page_limit");
  const margins = new Map<string, number>();
  for (const text of literals) {
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    for (const line of new Set([...lines.slice(0, 2), ...lines.slice(-2)])) {
      if (line.length <= 160 && !/^art[ií]culo\b/i.test(line) && (/c[aá]mara de diputados|congreso|secretar[ií]a|[uú]ltima reforma|diario oficial|www\.|https?:\/\//i.test(line) || /^(?:p[aá]gina\s*)?\d{1,4}(?:\s*(?:de|\/)\s*\d{1,4})?$/i.test(line))) margins.set(line, (margins.get(line) || 0) + 1);
    }
  }
  const repeated = new Set([...margins].filter(([, count]) => count >= Math.max(3, Math.ceil(literals.length * .6))).map(([line]) => line));
  let removed = 0;
  const pages = literals.map((text, i): Page => {
    const lines = text.match(/[^\n]*\n|[^\n]+$/g) || []; const nonempty = lines.map((line, index) => line.trim() ? index : -1).filter(index => index >= 0);
    const edges = new Set([...nonempty.slice(0, 2), ...nonempty.slice(-2)]);
    const search_text = lines.filter((line, index) => { if (edges.has(index) && repeated.has(line.trim())) { removed += 1; return false; } return true; }).join("");
    const issues: Issue[] = [];
    if ((text.match(/[\p{L}\p{N}]/gu) || []).length < 80) issues.push({ code: "low_text", detail: "Comprobar portada, imagen o texto incompleto." });
    if (text.includes("\ufffd")) issues.push({ code: "replacement_characters", detail: "Caracteres de sustitución presentes." });
    const words = text.match(/\p{L}+/gu) || [];
    if (words.length > 60 && words.filter(word => word.length === 1).length / words.length > .3) issues.push({ code: "fragmented_words" });
    return { page_number: i + 1, text, search_text, characters: Array.from(text).length, ocr_applied: document.ocr ? null : false, issues };
  });
  const missing = (["published_date", "effective_date", "last_amendment"] as const).filter(field => !document[field]);
  const issues: Issue[] = [];
  if (removed) issues.push({ code: "repeated_margins_removed", detail: `${removed} márgenes excluidos sólo del índice derivado.` });
  if (missing.length) issues.push({ code: "missing_legal_dates", detail: "Fechas no determinadas; no se infieren del nombre ni de la descarga." });
  if (document.ocr) issues.push({ code: "page_ocr_unknown", detail: "OCR histórico sin trazabilidad por página; requiere revisión." });
  return { quality: { search_text: pages.map(page => page.search_text).join(PAGE_BREAK), pages_count: pages.length, flagged_pages: pages.filter(page => page.issues.length).map(page => page.page_number), missing_metadata: missing, issues, analyzer_version: 1 }, pages };
}

export async function extractDigital(data: Uint8Array, deadline: number): Promise<string[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: Uint8Array.from(data), useSystemFonts: true, useWorkerFetch: false, disableFontFace: true, stopAtErrors: true });
  const timer = setTimeout(() => { void task.destroy().catch(() => undefined); }, Math.max(1, deadline - Date.now()));
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 1500) throw new RefreshError("page_limit");
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      if (Date.now() >= deadline) throw new RefreshError("runtime_budget", true);
      const page = await pdf.getPage(number); const content = await page.getTextContent();
      pages.push(content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim());
      page.cleanup();
    }
    return pages;
  } finally { clearTimeout(timer); await task.destroy(); }
}

async function archiveOriginal(db: SupabaseClient, data: Uint8Array, hash: string, pdf: boolean) {
  const path = `originals/${hash.slice(0, 2)}/${hash}.${pdf ? "pdf" : "html"}`;
  await db.storage.from("legal-raw").upload(path, data, { upsert: false, contentType: pdf ? "application/pdf" : "text/html" });
  // Readback also handles an already existing immutable upload after retry.
  const stored = await checked(db.storage.from("legal-raw").download(path));
  if (digest(new Uint8Array(await stored.arrayBuffer())) !== hash) throw new RefreshError("storage_integrity_mismatch");
  return `legal-raw/${path}`;
}
async function ensureQuality(db: SupabaseClient, document: Document) {
  await completeDeclaredMetadata(db, document);
  const old = await checked(db.from("legal_document_quality").select("id,source_content_hash,analyzer_version").eq("id", document.id).maybeSingle()) as { source_content_hash: string; analyzer_version: number } | null;
  if (old?.source_content_hash === document.content_hash && old.analyzer_version >= 1) return false;
  const { quality, pages } = diagnosePages(document);
  const count = await checked(db.rpc("aurora_legal_write_quality", { p_document_id: document.id, p_hash: document.content_hash, p_quality: quality, p_pages: pages }));
  if (count !== pages.length) throw new RefreshError("quality_readback_mismatch");
  return true;
}

async function processDocument(db: SupabaseClient, source: RefreshSource, deadline: number): Promise<Result> {
  const config = source.config;
  if (!config.required_text?.length) throw new RefreshError("identity_not_configured");
  const response = await fetchOfficial(source.source_url, config.pdf !== false, deadline - 8000);
  const existing = await checked(db.from("legal_documents").select("*").eq("content_hash", response.hash).limit(20)) as Document[];
  const document = existing.find(item => comparable(item.source_url) === comparable(source.source_url)) || existing[0];
  if (document) {
    if (config.required_text.some(term => !normalize(document.full_text).includes(normalize(term)))) throw new RefreshError("document_identity_mismatch");
    const quality_analyzed = await ensureQuality(db, document);
    return { outcome: "unchanged", document, hash: response.hash, details: { bytes: response.data.length, quality_analyzed, human_review_preserved: true, readback: true, ...(document.source_url !== source.source_url ? { alias_of: document.source_url } : {}) } };
  }
  const pdf = response.data.subarray(0, 5).toString() === "%PDF-";
  let pages: string[] = [];
  try {
    if (pdf) pages = await extractDigital(response.data, deadline - 8000);
    else { const $ = load(response.data.toString("utf8")); $("script,style,nav,header,footer").remove(); pages = [$("body").text().replace(/\s+/g, " ").trim()]; }
  } catch (error) {
    if (error instanceof RefreshError && !error.retry) throw error;
    // Unsupported/scanned originals are preserved for the Python worker.
  }
  const text = pages.join(PAGE_BREAK);
  const sparse = pages.filter(page => (page.match(/[\p{L}\p{N}]/gu) || []).length < 40).length;
  const pending = !pages.length || normalize(text).length < 100 || sparse > pages.length / 2;
  if (!pending && config.required_text.some(term => !normalize(text).includes(normalize(term)))) throw new RefreshError("document_identity_mismatch");
  const storagePath = await archiveOriginal(db, response.data, response.hash, pdf);
  if (pending) return { outcome: "retry", hash: response.hash, error_code: "original_archived_ocr_pending", details: { original_verified: true, storage_path: storagePath, bytes: response.data.length, pages_detected: pages.length, extraction_status: "pending_ocr_or_supported_extractor", error_code: "original_archived_ocr_pending", review_status: "no_revisado" } };
  const base = { source_url: source.source_url, fetched_at: response.checked_at, content_hash: response.hash, source_content_hash: response.hash, jurisdiction: config.jurisdiction || "MX", effective_date: null, last_amendment: null, review_status: "no_revisado", notes: NOTE };
  const sourceId = legalIdentity(`legal_sources|${source.source_url}|${response.hash}`);
  const docId = legalIdentity(`legal_documents|${source.source_url}|${response.hash}`);
  await checked(db.from("legal_sources").upsert({ ...base, id: sourceId, name: config.title, type: config.type || "documento_oficial", url: source.source_url, status: "descargado" }, { onConflict: "source_url,content_hash", ignoreDuplicates: true }));
  await checked(db.from("legal_documents").upsert({ ...base, id: docId, source_id: sourceId, title: config.title, version: `descarga-${response.checked_at.slice(0, 10)}`, published_date: null, storage_path: storagePath, full_text: text, ocr: false, media_type: pdf ? "application/pdf" : "text/html" }, { onConflict: "source_url,content_hash", ignoreDuplicates: true }));
  const saved = await checked(db.from("legal_documents").select("*").eq("source_url", source.source_url).eq("content_hash", response.hash).single()) as Document;
  if (saved.full_text !== text || saved.storage_path !== storagePath) throw new RefreshError("extraction_conflict");
  await ensureQuality(db, saved);
  return { outcome: "imported", document: saved, hash: response.hash, details: { bytes: response.data.length, pages: pages.length, original_verified: true, storage_path: storagePath, extraction_status: sparse ? "digital_with_flagged_pages" : "digital", article_index_pending: config.index_articles !== false, quality_analyzed: true, readback: true, legal_change_verified: false, review_status: "no_revisado" } };
}

export async function runLegalRefresh(db: SupabaseClient, options: { now?: Date; limit?: number; maxMs?: number; runKey?: string; trigger?: "manual" | "schedule" } = {}) {
  const started = options.now || new Date(); const deadline = Date.now() + Math.min(options.maxMs || 40_000, 40_000);
  const owner = randomUUID(); const trigger = options.trigger || "schedule";
  const runKey = options.runKey || (trigger === "manual" ? `vercel-manual-${owner}` : `vercel-${started.toISOString().slice(0, 14)}${Math.floor(started.getUTCMinutes() / 20)}`);
  const claim = await checked(db.rpc("aurora_legal_refresh_begin", { p_run_key: runKey, p_owner: owner, p_trigger: trigger }));
  if (!claim.claimed) return { status: "skipped", reason: claim.reason, run_id: claim.run_id };
  const summary = { imported: 0, unchanged: 0, index_checked: 0, retry: 0, blocked: 0, discovered: 0, quality_analyzed: 0, processed: 0, remaining_in_batch: 0, runtime: "vercel-digital", advanced_ocr_scheduled: false };
  try {
    const seeds = [...(selected.documents as SourceConfig[]).map(config => registry(config, "document")), ...(selected.indexes as SourceConfig[]).map(config => registry(config, "index"))];
    if (seeds.some(seed => !officialUrl(seed.source_url))) throw new RefreshError("configured_source_not_allowed");
    await checked(db.from("legal_refresh_sources").upsert(seeds, { onConflict: "source_url", ignoreDuplicates: true }));
    const sources = await checked(db.from("legal_refresh_sources").select("*").eq("enabled", true).neq("status", "blocked").order("last_checked_at", { ascending: true, nullsFirst: true }).limit(1000)) as RefreshSource[];
    const due = sources.filter(source => !source.next_attempt_at || Date.parse(source.next_attempt_at) <= started.getTime());
    due.sort((a, b) => Number(a.kind !== "index") - Number(b.kind !== "index"));
    const previous = await checked(db.from("legal_refresh_events").select("source_id").eq("run_id", claim.run_id));
    const seen = new Set(previous.map(event => event.source_id)); const queue = due.filter(source => !seen.has(source.id));
    let processed = 0;
    while (queue.length && processed < Math.min(options.limit || 3, 3) && Date.now() < deadline - 12_000) {
      const source = queue.shift()!;
      if (!await checked(db.rpc("aurora_legal_refresh_heartbeat", { p_run_id: claim.run_id, p_owner: owner }))) throw new RefreshError("lease_lost", true);
      let result: Result;
      try {
        if (source.kind === "index") {
          const response = await fetchOfficial(source.source_url, false, deadline - 8000);
          const candidates = discoverOfficial(source, response.data.toString("utf8"), sources);
          const inserted = await checked(db.from("legal_refresh_sources").upsert(candidates, { onConflict: "source_url", ignoreDuplicates: true }).select("id"));
          result = { outcome: "index_checked", hash: response.hash, details: { matching_pdf_links: candidates.length, discovered: inserted.length, http_status: response.status_code } };
          summary.discovered += inserted.length;
        } else result = await processDocument(db, source, deadline);
      } catch (error) {
        const failure = error instanceof RefreshError ? error : new RefreshError("processing_failure", true);
        const exhausted = failure.retry && source.consecutive_failures >= 7;
        result = { outcome: failure.retry && !exhausted ? "retry" : "blocked", error_code: exhausted ? "retry_limit_reached" : failure.code, details: { error_code: exhausted ? "retry_limit_reached" : failure.code, last_error_code: failure.code, raw_error_recorded: false } };
      }
      const accepted = await checked(db.rpc("aurora_legal_refresh_record", { p_run_id: claim.run_id, p_owner: owner, p_source_id: source.id, p_outcome: result.outcome, p_document_id: result.document?.id || null, p_hash: result.hash || null, p_details: result.details, p_error_code: result.error_code || null }));
      if (!accepted) throw new RefreshError("lease_lost", true);
      summary[result.outcome] += 1; summary.processed += 1; summary.quality_analyzed += Number(!!result.details.quality_analyzed); processed += 1;
    }
    // Rebuild totals from durable events, including checkpoints from an
    // interrupted attempt that resumed the same run key.
    const events = await checked(db.from("legal_refresh_events").select("outcome,details").eq("run_id", claim.run_id)) as { outcome: Outcome; details: Record<string, unknown> }[];
    for (const outcome of ["imported", "unchanged", "index_checked", "retry", "blocked"] as const) summary[outcome] = events.filter(event => event.outcome === outcome).length;
    summary.processed = events.length;
    summary.discovered = events.reduce((count, event) => count + Number(event.details.discovered || 0), 0);
    summary.quality_analyzed = events.reduce((count, event) => count + Number(!!event.details.quality_analyzed), 0);
    summary.remaining_in_batch = queue.length + summary.discovered;
    const status = summary.retry || summary.blocked || summary.remaining_in_batch ? "partial" : "success";
    if (!await checked(db.rpc("aurora_legal_refresh_finish", { p_run_id: claim.run_id, p_owner: owner, p_status: status, p_summary: summary }))) throw new RefreshError("lease_lost", true);
    return { status, run_id: claim.run_id, summary };
  } catch (error) {
    await db.rpc("aurora_legal_refresh_finish", { p_run_id: claim.run_id, p_owner: owner, p_status: "failed", p_summary: summary, p_error_code: error instanceof RefreshError ? error.code : "worker_failure" });
    throw error;
  }
}
