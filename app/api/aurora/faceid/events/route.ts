import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
import { verifyAuroraPassword, takeAuroraLoginAttempt } from "@/lib/aurora/access";
import { auroraIntegration } from "@/lib/aurora/attendance-server";
import { mexicoDate } from "@/lib/aurora/attendance";
import { faceIDEvent, FACEID_IMAGE_BYTES } from "@/lib/aurora/faceid";
import { boundedFaceIDBody, enrollFaceID, FaceIDError, faceIDKey, normalizeFaceIDImage, recognizeFaceID, validateEnrollmentFace } from "@/lib/aurora/faceid-server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  try {
    const type = req.headers.get("content-type") || "";
    if (!type.startsWith("multipart/form-data;")) return json({ error: "Solicitud facial inválida." }, 400);
    const bytes = await boundedFaceIDBody(req, FACEID_IMAGE_BYTES + 16384);
    const form = await new Response(new Uint8Array(bytes), { headers: { "content-type": type } }).formData().catch(() => null);
    if (!form || Array.from(form.keys()).sort().join(",") !== "file,payload") return json({ error: "Solicitud facial inválida." }, 400);
    const file = form.get("file"), payload = form.get("payload");
    if (!(file instanceof File) || typeof payload !== "string" || payload.length > 4096) return json({ error: "Falta la fotografía o sus datos." }, 400);
    const parsed = faceIDEvent.safeParse(JSON.parse(payload));
    if (!parsed.success) return json({ error: "Revisa los datos del registro facial." }, 400);
    const input = parsed.data;
    if (input.action === "enroll") {
      if (input.consent_date > mexicoDate(new Date())) return json({ error: "La autorización no puede tener una fecha futura." }, 400);
      if (!await takeAuroraLoginAttempt("faceid-stepup")) return json({ error: "Espera antes de intentar nuevamente." }, 429);
      if (!await verifyAuroraPassword(input.password)) return json({ error: "La contraseña no coincide." }, 401);
    }
    const { tenant_id } = await auroraIntegration(), db = getSupabaseAdmin();
    const config = await db.from("aurora_faceid_settings").select("enabled").eq("tenant_id", tenant_id).maybeSingle();
    if (config.error) return dbError(config.error);
    if (!config.data?.enabled) return json({ error: "El checador protegido todavía no está activado." }, 409);
    const image = await normalizeFaceIDImage(file), key = await faceIDKey(tenant_id);
    if (input.action === "checkin") {
      // The employee comes only from the provider match, never a client field.
      const employee = await recognizeFaceID(key, image);
      const { data, error } = await db.rpc("aurora_faceid_checkin", {
        p_tenant: tenant_id, p_request: input.request_id, p_employee: employee, p_actor: auth.email,
        p_lat: input.location?.lat ?? null, p_lng: input.location?.lng ?? null, p_accuracy: input.location?.accuracy ?? null,
      });
      if (error) return dbError(error);
      return json({ result: data });
    }
    await validateEnrollmentFace(key, image);
    const reservation = await db.rpc("aurora_reserve_faceid_enrollment", { p_tenant: tenant_id, p_request: input.request_id,
      p_employee: input.employee_id, p_actor: auth.email, p_consent: input.consent_reference, p_date: input.consent_date });
    if (reservation.error) return dbError(reservation.error);
    if (reservation.data === "completed") return json({ ok: true, duplicate: true });
    if (reservation.data !== "reserved") return json({ error: "Esta alta está pendiente de revisión. No vuelvas a cargar la fotografía hasta conciliarla con ARIA.", request_id: input.request_id }, 409);
    let imageId: string | null = null;
    try {
      imageId = await enrollFaceID(key, input.employee_id, image);
      const saved = await db.rpc("aurora_finish_faceid_enrollment", { p_tenant: tenant_id, p_request: input.request_id, p_image: imageId });
      if (saved.error) throw new Error("pending");
      return json({ ok: true }, 201);
    } catch {
      // The provider may have accepted a request even if its response was lost.
      await db.from("aurora_faceid_operations").update({ state: "uncertain", provider_image_id: imageId }).eq("tenant_id", tenant_id).eq("id", input.request_id).neq("state", "completed");
      return json({ error: "No se pudo confirmar el alta completa. Conserva este folio y revisa CompreFace antes de repetirla.", request_id: input.request_id }, 503);
    }
  } catch (error) {
    if (error instanceof FaceIDError) return json({ error: error.message }, error.status);
    if (error instanceof SyntaxError) return json({ error: "Solicitud facial inválida." }, 400);
    return json({ error: "No se completó el registro facial." }, 503);
  }
}
