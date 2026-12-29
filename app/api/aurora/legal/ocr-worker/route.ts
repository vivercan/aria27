import { NextRequest, NextResponse } from "next/server";
import { verifyOcrIdentity } from "@/lib/aurora/legal-ocr-identity";
import { createLegalRefreshClient } from "@/lib/aurora/legal-refresh-client";
import { executeOcrCommand, OCR_BODY_LIMIT, OcrCommandError } from "@/lib/aurora/legal-ocr-worker";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;
const response = (body: object, status = 200) => NextResponse.json(body, { status,
  headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });

async function readBounded(request: NextRequest) {
  if (Number(request.headers.get("content-length")) > OCR_BODY_LIMIT) throw new Error("too_large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("missing_body");
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > OCR_BODY_LIMIT) { await reader.cancel(); throw new Error("too_large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(request: NextRequest) {
  // Shipping code does not activate this credential boundary.
  if (process.env.AURORA_LEGAL_OCR_OIDC_ENABLED !== "true") return response({ error: "worker_disabled" }, 503);
  const bearer = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_.-]+)$/)?.[1];
  if (!bearer) return response({ error: "unauthorized" }, 401);
  let identity;
  try { identity = await verifyOcrIdentity(bearer); } catch { return response({ error: "unauthorized" }, 401); }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return response({ error: "invalid_content_type" }, 415);
  let body;
  try { body = await readBounded(request); } catch { return response({ error: "invalid_body" }, 413); }
  try {
    const db = createLegalRefreshClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    return response(await executeOcrCommand(db, identity, body));
  } catch (error) {
    // Typed errors contain fixed public codes; never echo raw upstream errors.
    if (error instanceof OcrCommandError) return response({ error: error.message }, error.status);
    return response({ error: "worker_temporarily_unavailable" }, 503);
  }
}
