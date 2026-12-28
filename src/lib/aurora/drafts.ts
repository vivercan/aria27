import { z } from "zod";
import { isResource, schemas, type Resource } from "./schema";
export type PrivateDraft = { id: string; resource: Resource; record_id: string | null; record_version: string | null; request_id: string; payload: Record<string, unknown>; revision: number; saved_at: string; cleared_at: string | null };
export const draftInput = z.object({
  action: z.enum(["save", "clear"]), resource: z.string().refine(isResource),
  record_id: z.uuid().nullable(), record_version: z.iso.datetime({ offset: true }).nullable(),
  request_id: z.uuid(), revision: z.number().int().min(0),
  payload: z.record(z.string(), z.unknown()),
}).strict().superRefine((v, ctx) => {
  if (JSON.stringify(v.payload).length > 120000) ctx.addIssue({ code: "custom", message: "El borrador supera 120 mil caracteres" });
  if (isResource(v.resource)) {
    const allowed = new Set(Object.keys(schemas[v.resource].shape));
    if (Object.keys(v.payload).some(k => !allowed.has(k))) ctx.addIssue({ code: "custom", message: "El borrador contiene campos no permitidos" });
  }
});
export const draftKey = (resource: string, id: string | null) => `${resource}:${id || "new"}`;
export function principalKey(auth: { account_id: string | null; email: string }) { return auth.account_id ? `account:${auth.account_id}` : `owner:${auth.email}`; }
