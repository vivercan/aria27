import { NextRequest } from "next/server";
import { auroraDb } from "@/lib/aurora/scope";
import { requireAurora, json } from "@/lib/aurora/server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await requireAurora(req); if (!auth.ok) return auth.res;
  const result = await auroraDb(auth).rpc("aurora_export_workspace", { p_workspace: auth.workspace_id });
  if (result.error) return json({ error: "No se pudo generar la exportación completa. Si supera 3 MB o 10,000 registros por sección, requiere una exportación administrada." }, 422);
  const body = JSON.stringify({ format: "aurora-workspace-v1", exported_at: new Date().toISOString(), scope: "Datos e inventario de documentos de esta empresa. Los archivos originales se descargan desde Documentos. No contiene contraseñas, sesiones ni credenciales.", tables: result.data });
  return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="AURORA_datos.json"', "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" } });
}
