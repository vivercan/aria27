import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { requireAurora, json, dbError } from "@/lib/aurora/server";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const input = z.object({ kind: z.enum(["document", "template", "source"]), id: z.uuid() }).strict();
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const p = input.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!p.success) return json({ error: "Descarga inválida" }, 400);
  const db = getSupabaseAdmin(), isDocument = p.data.kind === "document", isSource = p.data.kind === "source";
  const r = isSource
    ? await db.from("legal_refresh_sources").select("storage_path:last_original_storage_path,content_hash:last_original_hash,title").eq("id", p.data.id).maybeSingle()
    : isDocument
    ? await db.from("legal_documents").select("storage_path,content_hash,title,media_type").eq("id", p.data.id).maybeSingle()
    : await db.from("template_catalog").select("file_path,content_hash,name,format").eq("id", p.data.id).maybeSingle();
  if (r.error) return dbError(r.error); if (!r.data) return json({ error: "Original no encontrado" }, 404);
  const row = r.data as Record<string, string>;
  const path = row.storage_path || row.file_path;
  if(isSource&&!path)return json({error:"Esta fuente aún no tiene un original conservado"},404);
  const suffix=path?.split(".").pop();
  if (!/^[a-f0-9]{64}$/.test(row.content_hash)||!["pdf","html","docx"].includes(suffix||"")||path!==`legal-raw/${isDocument||isSource?"originals":"templates"}/${row.content_hash.slice(0,2)}/${row.content_hash}.${suffix}`) return json({ error: "Referencia de archivo inconsistente" }, 409);
  const file = await db.storage.from("legal-raw").download(path.slice("legal-raw/".length));
  if (file.error || !file.data) return json({ error: "No fue posible recuperar el original" }, 503);
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== row.content_hash) return json({ error: "La huella del archivo no coincide con el catálogo" }, 409);
  const ext = path.split(".").pop()!;
  const filename = (row.title || row.name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "_").slice(0, 90);
  const mime = ext === "pdf" ? "application/pdf" : ext === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/octet-stream";
  // Vercel limits buffered responses to 4.5 MB. Verify the original before
  // issuing a short-lived download; keep HTML behind the inert response below.
  if (bytes.byteLength > 4_000_000 && (ext === "pdf" || ext === "docx")) {
    const signed = await db.storage.from("legal-raw").createSignedUrl(path.slice("legal-raw/".length), 60, { download: `${filename}.${ext}` });
    if (signed.error || !signed.data?.signedUrl) return json({ error: "No fue posible preparar la descarga del original" }, 503);
    return new Response(null, { status: 302, headers: {
      "Location": signed.data.signedUrl, "Cache-Control": "private, no-store", "Vary": "Cookie",
      "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Content-SHA256": row.content_hash,
    } });
  }
  return new Response(bytes, { headers: { "Content-Type": mime, "Content-Disposition": `attachment; filename="${filename}.${ext}"`, "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox", "X-Content-SHA256": row.content_hash } });
}
