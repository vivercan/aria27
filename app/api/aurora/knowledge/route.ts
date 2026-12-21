import { NextRequest } from "next/server";
import { requireAurora, json } from "@/lib/aurora/server";
import { getKnowledge } from "@/lib/aurora/knowledge-server";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export async function GET(req: NextRequest) { const auth = await requireAurora(req); if (!auth.ok) return auth.res; return json(await getKnowledge()); }
