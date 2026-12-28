import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** One client per invocation: the whole HTTP workload expires before Vercel's 60-second cap. */
export function createBackupClient(url: string, key: string) {
  const deadline = Date.now() + 53_000;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: {
    fetch: (input, init) => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return Promise.reject(new Error("invocation_deadline"));
      const perRequest = String(input).endsWith("/rpc/aurora_backup_begin") ? 45_000 : 12_000;
      return fetch(input, { ...init, signal: AbortSignal.any([AbortSignal.timeout(Math.min(remaining, perRequest)), ...(init?.signal ? [init.signal] : [])]) });
    },
  } });
}
export const BACKUP_BUCKET = "backups";
export const BACKUP_MAX_BYTES = 52 * 1024 * 1024;
export const backupHash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
export type BackupItem = { id: number; kind: "table" | "file" | "schema"; item_key: string; payload?: unknown; payload_json?: string; source_bucket: string | null; source_path: string | null; attempts: number };
const failure = (code: string): never => { throw new Error(code); };

/** Compare both the source version and the bytes read back from the private copy. */
export async function copyBackupItem(db: SupabaseClient, runId: string, item: BackupItem, worker?: string) {
  let bytes: Uint8Array;
  if (item.kind === "file") {
    if (!["aurora-rh", "legal-raw"].includes(item.source_bucket || "") || !item.source_path) return failure("invalid_source");
    const before = await db.rpc("aurora_backup_source_matches", { p_item: item.id });
    if (before.error || before.data !== true) return failure("source_changed_or_missing");
    const source = await db.storage.from(item.source_bucket!).download(item.source_path);
    if (source.error || !source.data) return failure("source_download_failed");
    if (source.data.size > BACKUP_MAX_BYTES) return failure("file_above_limit");
    bytes = new Uint8Array(await source.data.arrayBuffer());
    const after = await db.rpc("aurora_backup_source_matches", { p_item: item.id });
    if (after.error || after.data !== true) return failure("source_changed_during_copy");
  } else {
    bytes = new TextEncoder().encode(item.payload_json ?? JSON.stringify(item.payload));
    if (bytes.byteLength > BACKUP_MAX_BYTES) return failure("table_chunk_above_limit");
  }
  const hash = backupHash(bytes);
  const payload = item.kind === "file" && item.payload_json ? JSON.parse(item.payload_json) : item.payload;
  const expected = payload && typeof payload === "object" && "expected_sha256" in payload ? payload.expected_sha256 : null;
  if (typeof expected === "string" && /^[a-f0-9]{64}$/.test(expected) && hash !== expected) return failure("original_integrity_failed");
  const path = `aurora-v1/${runId}/items/${item.id}${worker ? "-" + worker : ""}.${item.kind === "file" ? "bin" : "json"}`;
  const upload = await db.storage.from(BACKUP_BUCKET).upload(path, bytes, { upsert: true, contentType: "application/octet-stream", cacheControl: "0" });
  if (upload.error) return failure("copy_upload_failed");
  const verify = await db.storage.from(BACKUP_BUCKET).download(path);
  if (verify.error || !verify.data) return failure("copy_readback_failed");
  const readback = new Uint8Array(await verify.data.arrayBuffer());
  if (readback.byteLength !== bytes.byteLength || backupHash(readback) !== hash) return failure("copy_integrity_failed");
  return { backup_path: path, sha256: hash, size_bytes: bytes.byteLength, verified_at: new Date().toISOString(), status: "verified", last_error: null };
}

/** One bounded invocation; durable checkpoints allow the next cron to resume. */
export async function runAuroraBackup(db: SupabaseClient, commit?: string, budgetMs = 38_000) {
  const started = Date.now(), worker = randomUUID();
  const begin = await db.rpc("aurora_backup_begin", { p_worker: worker, p_commit: commit || null });
  if (begin.error || !begin.data?.id) return failure("snapshot_prepare_failed");
  const runId: string = begin.data.id;
  if (!begin.data.claimed) return { id: runId, status: begin.data.status, processed: 0 };
  let processed = 0;
  try {
    const batch = await db.rpc("aurora_backup_batch", { p_run: runId });
    if (batch.error) return failure("checkpoint_read_failed");
    for (const item of (batch.data || []) as BackupItem[]) {
      if (Date.now() - started > budgetMs) break;
      const claimed = await db.rpc("aurora_backup_claim_item", { p_run: runId, p_worker: worker, p_item: item.id });
      if (claimed.error || claimed.data !== true) return failure("item_lease_lost");
      let result: object;
      try { result = await copyBackupItem(db, runId, item, worker); }
      catch (err) { result = { status: "error", last_error: err instanceof Error && /^[a-z_]+$/.test(err.message) ? err.message : "copy_failed" }; }
      const saved = await db.rpc("aurora_backup_checkpoint_item", { p_run: runId, p_worker: worker, p_item: item.id, p_result: result });
      if (saved.error || saved.data !== true) return failure("checkpoint_write_failed");
      processed++;
    }
    const [verified, remaining, retryable] = await Promise.all([
      db.from("aurora_backup_items").select("id", { count: "exact", head: true }).eq("run_id", runId).eq("status", "verified"),
      db.from("aurora_backup_items").select("id", { count: "exact", head: true }).eq("run_id", runId).neq("status", "verified"),
      db.from("aurora_backup_items").select("id", { count: "exact", head: true }).eq("run_id", runId).neq("status", "verified").lt("attempts", 3),
    ]);
    if ([verified, remaining, retryable].some(r => r.error || r.count === null)) return failure("coverage_check_failed");
    const run = await db.from("aurora_backup_runs").select("coverage_errors").eq("id", runId).single();
    if (run.error || !run.data) return failure("coverage_read_failed");
    let coverageErrors = run.data.coverage_errors;
    if (remaining.count === 0) {
      const integrity = await db.rpc("aurora_backup_integrity_errors", { p_run: runId });
      if (integrity.error || !Number.isInteger(integrity.data)) return failure("reference_integrity_check_failed");
      coverageErrors = integrity.data;
    }
    const status = remaining.count === 0 ? coverageErrors ? "partial" : "complete" : retryable.count === 0 ? "partial" : "running";
    let manifest: { manifest_path: string; manifest_sha256: string } | undefined;
    if (status !== "running") {
      const entries: Record<string, unknown>[] = [];
      for (let offset = 0; ; offset += 500) {
        const page = await db.from("aurora_backup_items").select("id,kind,item_key,source_bucket,source_path,source_version,backup_path,sha256,size_bytes,status,last_error,verified_at")
          .eq("run_id", runId).order("id").range(offset, offset + 499);
        if (page.error) return failure("manifest_read_failed");
        entries.push(...(page.data || []));
        if ((page.data?.length || 0) < 500) break;
      }
      const info = await db.from("aurora_backup_runs").select("started_at,table_count,file_count,item_count,commit_sha,coverage_errors").eq("id", runId).single();
      if (info.error || !info.data || entries.length !== info.data.item_count) return failure("manifest_count_mismatch");
      const body = new TextEncoder().encode(JSON.stringify({ format: "aurora-backup-v1", run_id: runId, status, ...info.data, coverage_errors: coverageErrors, completed_at: new Date().toISOString(), scope: "Aurora tables and private aurora-rh/legal-raw storage. Logical snapshot; Supabase platform configuration and managed disaster recovery are separate.", entries }));
      const path = `aurora-v1/${runId}/manifest-${worker}.json`, hash = backupHash(body);
      const uploaded = await db.storage.from(BACKUP_BUCKET).upload(path, body, { contentType: "application/json", cacheControl: "0", upsert: true });
      if (uploaded.error) return failure("manifest_upload_failed");
      const readback = await db.storage.from(BACKUP_BUCKET).download(path);
      if (readback.error || !readback.data || backupHash(new Uint8Array(await readback.data.arrayBuffer())) !== hash) return failure("manifest_integrity_failed");
      manifest = { manifest_path: path, manifest_sha256: hash };
    }
    const saved = await db.from("aurora_backup_runs").update({ status, coverage_errors: coverageErrors, verified_count: verified.count, ...(manifest || {}), ...(status !== "running" ? { completed_at: new Date().toISOString() } : {}), last_error: status === "partial" ? "Missing source files or items failed after three attempts" : null }).eq("id", runId).eq("lease_owner", worker).eq("status", "running").gt("lease_until", new Date().toISOString()).select("id").maybeSingle();
    if (saved.error || !saved.data) return failure("run_checkpoint_failed");
    // Release only the temporary staging copy after its durable private copy AND
    // manifest have both passed readback. Original application tables are untouched.
    if (status === "complete" && manifest) {
      const released = await db.from("aurora_backup_items").update({ payload: null }).eq("run_id", runId).eq("status", "verified");
      if (released.error) await db.from("aurora_backup_runs").update({ last_error: "Verified backup complete; temporary staging release pending" }).eq("id", runId);
    }
    return { id: runId, status, processed, verified: verified.count, remaining: remaining.count };
  } finally {
    await db.from("aurora_backup_runs").update({ lease_until: null, lease_owner: null }).eq("id", runId).eq("lease_owner", worker);
  }
}
