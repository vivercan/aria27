import { z } from "zod";

export const FACEID_IMAGE_BYTES = 2 * 1024 * 1024;
export const FACEID_THRESHOLD = 0.90; // Preserve the existing ARIA checador criterion.
export type FaceIDStatus = { configured: boolean; enabled: boolean; verified_at: string | null };
export type FaceIDEmployee = { id: string; full_name: string; employee_number: string | null };
export const faceIDLocation = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  accuracy: z.number().finite().min(0).max(100000),
}).strict().nullable();
export type FaceIDLocation = z.infer<typeof faceIDLocation>;
export const faceIDEvent = z.discriminatedUnion("action", [
  z.object({ action: z.literal("checkin"), request_id: z.uuid(), location: faceIDLocation }).strict(),
  z.object({ action: z.literal("enroll"), request_id: z.uuid(), employee_id: z.uuid(),
    password: z.string().min(1).max(256), consent_reference: z.string().trim().min(5).max(1000),
    consent_date: z.iso.date(), }).strict(),
]);
export const faceIDSettings = z.discriminatedUnion("action", [
  z.object({ action: z.literal("configure"), key: z.uuid(), password: z.string().min(1).max(256) }).strict(),
  z.object({ action: z.literal("enable"), enabled: z.boolean(), password: z.string().min(1).max(256) }).strict(),
]);
