import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { diagnosePages, legalIdentity, officialUrl } from "./legal-refresh";
import type { OcrIdentity } from "./legal-ocr-identity";

export const OCR_BODY_LIMIT = 3_750_000;
export class OcrCommandError extends Error {
  constructor(readonly status: 400 | 409 | 503) {
    super(status === 400 ? "worker_invalid_request" : status === 409 ? "worker_command_rejected" : "worker_temporarily_unavailable");
  }
}
const common = { request_id: z.uuid() };
const target = { source_id: z.uuid(), content_hash: z.string().regex(/^[a-f0-9]{64}$/) };
export const ocrCommand = z.discriminatedUnion("command", [
  z.object({ ...common, command: z.literal("begin") }).strict(),
  z.object({ ...common, command: z.literal("next") }).strict(),
  z.object({ ...common, command: z.literal("finish"), failed: z.boolean().optional() }).strict(),
  z.object({ ...common, ...target, command: z.literal("fail"),
    error_code: z.enum(["extraction_timeout", "extraction_failed", "original_integrity_failed", "result_too_large", "identity_mismatch"]),
  }).strict(),
  z.object({ ...common, ...target, command: z.literal("complete"),
    full_text: z.string().min(1).max(3_000_000).refine(value => !value.includes("\0")),
    ocr: z.boolean(), pages_ocr: z.array(z.boolean()).min(1).max(1500),
  }).strict(),
]);
const norm = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
type Row = Record<string, unknown>;
type QueuedSource = { id: string; source_url: string; title: string; enabled: boolean; kind: string; status: string;
  error_code: string | null; last_original_hash: string; last_original_storage_path: string;
  config: { required_text?: string[]; pdf?: boolean } };

export function validOcrSource(source: QueuedSource): boolean {
  return source.enabled && source.kind === "document" && source.status !== "blocked" &&
    source.error_code === "original_archived_ocr_pending" && source.config.pdf !== false &&
    !!officialUrl(source.source_url) && /^[a-f0-9]{64}$/.test(source.last_original_hash) &&
    source.last_original_storage_path === "legal-raw/originals/" + source.last_original_hash.slice(0, 2) + "/" + source.last_original_hash + ".pdf" &&
    Array.isArray(source.config.required_text) && source.config.required_text.length > 0 &&
    source.config.required_text.every(term => typeof term === "string" && term.trim().length > 0);
}

/** Only legal-queue commands exist. No client table, bucket, path or RPC names. */
export async function executeOcrCommand(db: SupabaseClient, identity: OcrIdentity, rawBody: string) {
  let command: z.infer<typeof ocrCommand>;
  try { command = ocrCommand.parse(JSON.parse(rawBody)); } catch { throw new OcrCommandError(400); }
  const data: Row = {};
  if (command.command === "finish") data.failed = command.failed ?? false;
  if (command.command === "complete" || command.command === "fail") {
    data.source_id = command.source_id; data.content_hash = command.content_hash;
    if (command.command === "fail") data.error_code = command.error_code;
    else {
      const { data: source, error } = await db.from("legal_refresh_sources").select("id,source_url,title,enabled,kind,status,error_code,last_original_hash,last_original_storage_path,config")
        .eq("id", command.source_id).maybeSingle();
      if (error) throw new OcrCommandError(503);
      // An exact successful retry is handled in the transactional RPC even when
      // the source is no longer pending. Never import from caller-supplied URLs.
      if (source && validOcrSource(source as QueuedSource) && source.last_original_hash === command.content_hash) {
        const literalPages = command.full_text.split("\n\f\n");
        if (literalPages.length !== command.pages_ocr.length || command.ocr !== command.pages_ocr.some(Boolean) ||
            !command.full_text.trim() || !source.config.required_text.every((term: string) => norm(command.full_text).includes(norm(term)))) {
          throw new OcrCommandError(409);
        }
        const diagnosed = diagnosePages({ full_text: command.full_text, ocr: command.ocr,
          published_date: null, effective_date: null, last_amendment: null });
        diagnosed.pages.forEach((page, i) => {
          page.ocr_applied = command.pages_ocr[i];
          if (page.ocr_applied) page.issues.push({ code: "ocr_requires_review", detail: "Reconocimiento automático pendiente de revisión humana." });
        });
        diagnosed.quality.flagged_pages = diagnosed.pages.filter(page => page.issues.length > 0).map(page => page.page_number);
        data.full_text = command.full_text; data.ocr = command.ocr;
        data.quality = diagnosed.quality; data.pages = diagnosed.pages;
        data.source_record_id = legalIdentity("legal_sources|" + source.source_url + "|" + command.content_hash);
        data.document_id = legalIdentity("legal_documents|" + source.source_url + "|" + command.content_hash);
      }
    }
  }
  const { data: result, error } = await db.rpc("aurora_legal_ocr_command", {
    p_run_key: identity.runKey, p_owner: legalIdentity("aurora-ocr-owner|" + identity.runKey),
    p_request_id: command.request_id, p_jti: identity.jti, p_body_hash: hash(rawBody),
    p_command: command.command, p_trigger: identity.trigger, p_data: data,
  });
  if (error) {
    const code = String(error.code || "");
    // Business validation/replay/lease and constraint conflicts are permanent.
    // Network, pool, timeout and unavailable-server errors remain retryable.
    if (code === "P0001" || code.startsWith("23")) throw new OcrCommandError(409);
    if (code.startsWith("22")) throw new OcrCommandError(400);
    throw new OcrCommandError(503);
  }
  if (command.command !== "next" || !result?.source) return result;
  const source = result.source as QueuedSource;
  if (!validOcrSource(source)) throw new OcrCommandError(409);
  const path = source.last_original_storage_path.slice("legal-raw/".length);
  const signed = await db.storage.from("legal-raw").createSignedUrl(path, 300);
  if (signed.error || !signed.data?.signedUrl) throw new OcrCommandError(503);
  return { run_id: result.run_id, source: { id: source.id, title: source.title,
    source_url: source.source_url, content_hash: source.last_original_hash,
    download_url: signed.data.signedUrl, required_text: source.config.required_text } };
}
