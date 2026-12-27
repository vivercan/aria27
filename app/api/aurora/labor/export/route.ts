import { NextRequest } from "next/server";
import { z } from "zod";
import { overtimeInput, overtimeDocument } from "@/lib/aurora/labor";
import { exportPdf, exportWord } from "@/lib/aurora/export-document";
import { requireAurora, json } from "@/lib/aurora/server";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const p = z.object({ values: overtimeInput, format: z.enum(["pdf", "docx"]) }).strict().safeParse(await req.json().catch(() => null));
  if (!p.success) return json({ error: "Revisa los datos del cálculo" }, 400);
  try {
    const document = overtimeDocument(p.data.values), bytes = p.data.format === "pdf" ? await exportPdf(document) : await exportWord(document);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": p.data.format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename="AURORA_tiempo_extraordinario.${p.data.format}"`, "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" } });
  } catch (e) { return json({ error: e instanceof Error ? e.message : "No se pudo generar el cálculo" }, 422); }
}
