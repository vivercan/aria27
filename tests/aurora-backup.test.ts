import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { backupHash, copyBackupItem, type BackupItem } from "@/lib/aurora/backup";
function fake({ corrupted = false, versions = [true, true], uploadFail = false } = {}) {
  const bytes = new TextEncoder().encode("Documento sintético íntegro");
  let uploaded: Uint8Array = bytes;
  const db = { rpc: vi.fn().mockImplementation(async () => ({ data: versions.shift(), error: null })), storage: { from: vi.fn((bucket: string) => ({
    download: vi.fn(async () => ({ error: null, data: new Blob([new Uint8Array(bucket === "backups" ? corrupted ? new Uint8Array([1]) : uploaded : bytes).buffer]) })),
    upload: vi.fn(async (_path: string, data: Uint8Array) => { uploaded = data; return { error: uploadFail ? { message: "denied" } : null }; }),
  })) } };
  return { db: db as unknown as SupabaseClient, raw: db, bytes };
}
const item: BackupItem = { id: 1, kind: "file", item_key: "legal-raw/test.pdf", source_bucket: "legal-raw", source_path: "test.pdf", payload: {}, attempts: 0 };
describe("bounded private backup copies", () => {
  it("verifies the bytes read back and uses a separate immutable cut path", async () => {
    const { db, bytes } = fake();
    const result = await copyBackupItem(db, "cut", item);
    expect(result.sha256).toBe(backupHash(bytes)); expect(result.size_bytes).toBe(bytes.length);
    expect(result.backup_path).toBe("aurora-v1/cut/items/1.bin");
  });
  it("rejects a source changed before or during download", async () => {
    for (const versions of [[false], [true, false]]) await expect(copyBackupItem(fake({ versions }).db, "cut", item)).rejects.toThrow("source_changed");
  });
  it("rejects corrupt copies and failed uploads", async () => {
    await expect(copyBackupItem(fake({ corrupted: true }).db, "cut", item)).rejects.toThrow("integrity");
    await expect(copyBackupItem(fake({ uploadFail: true }).db, "cut", item)).rejects.toThrow("upload");
  });
  it("cannot back up unrelated buckets", async () => {
    const { db, raw } = fake();
    await expect(copyBackupItem(db, "cut", { ...item, source_bucket: "other-company" })).rejects.toThrow("invalid_source");
    expect(raw.storage.from).not.toHaveBeenCalled();
  });
  it("verifies table chunks without requesting source storage", async () => {
    const { db, raw } = fake();
    const result = await copyBackupItem(db, "cut", { ...item, kind: "table", payload: { table: "aurora_candidates", rows: [] } });
    expect(result.backup_path.endsWith(".json")).toBe(true); expect(raw.rpc).not.toHaveBeenCalled();
  });
  it("preserves raw Postgres bigint and numeric JSON without JS reserialization", async () => {
    const raw = '{"table":"aurora_test","rows":[{"n":9007199254740993,"decimal":0.123456789123456789}]}';
    const result = await copyBackupItem(fake().db, "cut", { ...item, kind: "table", payload_json: raw });
    expect(result.sha256).toBe(backupHash(new TextEncoder().encode(raw)));
  });
  it("does not copy an original whose catalog hash disagrees", async () => {
    await expect(copyBackupItem(fake().db, "cut", { ...item, payload_json: JSON.stringify({ expected_sha256: "0".repeat(64) }) })).rejects.toThrow("original_integrity_failed");
  });
});
