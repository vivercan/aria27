import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliDecompressSync } from "node:zlib";

// Store the repeated video compactly in Git; deploy a normal, seekable MP4.
const root = fileURLToPath(new URL("../../", import.meta.url));
const videos = [
  ["nature-loop-5min.mp4", "62b43a529eb8306ceff07a0a3f6265ac3b1d4470b4a493edfe2f02ee061a795b"],
  ["hummingbird-loop-5min.mp4", "6692fad5964b3907940abf52faf709907b2ba95a7c7499a716f694b1a1350a4e"],
];
const digest = value => createHash("sha256").update(value).digest("hex");

for (const [filename, expected] of videos) {
  const target = join(root, "public/aurora-rh", filename);
  if (!existsSync(target) || digest(readFileSync(target)) !== expected) {
    const content = brotliDecompressSync(readFileSync(join(root, "assets/aurora", filename + ".br")));
    if (digest(content) !== expected) throw new Error("Aurora: la integridad del video no coincide: " + filename);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target + ".tmp", content);
    renameSync(target + ".tmp", target);
  }
}
console.log("Aurora: videos de cinco minutos preparados y verificados.");
