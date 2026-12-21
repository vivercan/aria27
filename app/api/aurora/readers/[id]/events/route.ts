import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { json } from "@/lib/aurora/server";
import { boundedReaderBody, readerEventSchema, readerBodyHash, verifyReaderSignature } from "@/lib/aurora/reader-adapters";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return json({ error: "Lector no encontrado." }, 404);
  const limit = checkRateLimit(id, { key: "aurora-reader", max: 60, windowMs: 60_000 });
  if (!limit.allowed) return rateLimitResponse(limit);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Se requiere JSON." }, 415);
  let raw: string;
  try { raw = await boundedReaderBody(req); } catch { return json({ error: "Evento vacío o demasiado grande." }, 413); }
  try {
    const db = getSupabaseAdmin();
    const { data, error } = await db.rpc("aurora_reader_key", { p_reader: id });
    if (error) return json({ error: "Servicio temporalmente no disponible." }, 503);
    const key = data?.[0] as { secret: string; enabled: boolean; test_mode: boolean } | undefined;
    if (!key || !verifyReaderSignature(raw, req.headers.get("x-aurora-timestamp") || "", req.headers.get("x-aurora-signature") || "", key.secret)) return json({ error: "Firma no válida." }, 401);
    if (!key.enabled || !key.test_mode) return json({ error: "Lector no habilitado para pruebas." }, 403);
    let payload: unknown; try { payload = JSON.parse(raw); } catch { return json({ error: "JSON no válido." }, 400); }
    const event = readerEventSchema.safeParse(payload);
    if (!event.success) return json({ error: "Evento no válido. No envíes fotografías ni plantillas biométricas." }, 400);
    const receipt = await db.rpc("aurora_receive_reader", { p_reader: id, p_event_id: event.data.event_id, p_hash: readerBodyHash(raw), p_event: event.data });
    if (receipt.error) return json({ error: "No se pudo guardar el evento." }, 503);
    if (receipt.data === "conflict") return json({ error: "El identificador ya pertenece a otro contenido." }, 409);
    return json({ status: receipt.data, test_mode: true, attendance_written: false }, receipt.data === "duplicate" ? 200 : 202);
  } catch { return json({ error: "Servicio temporalmente no disponible." }, 503); }
}
