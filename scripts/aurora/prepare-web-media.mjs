import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliDecompressSync } from "node:zlib";

// Store the repeated video compactly in Git; deploy a normal, seekable MP4.
const root = fileURLToPath(new URL("../../", import.meta.url));
const target = join(root, "public/aurora-rh/nature-loop-5min.mp4");
const expected = "62b43a529eb8306ceff07a0a3f6265ac3b1d4470b4a493edfe2f02ee061a795b";
const digest = value => createHash("sha256").update(value).digest("hex");

if (!existsSync(target) || digest(readFileSync(target)) !== expected) {
  const content = brotliDecompressSync(readFileSync(join(root, "assets/aurora/nature-loop-5min.mp4.br")));
  if (digest(content) !== expected) throw new Error("Aurora: la integridad del video no coincide.");
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target + ".tmp", content);
  renameSync(target + ".tmp", target);
}
console.log("Aurora: video de cinco minutos preparado y verificado.");
