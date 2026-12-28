import { describe, expect, it } from "vitest";
import { operationInput, stageDays, mexicoDay, addCalendarDays, documentChecklist, normalizedEmail, normalizedPhone, validDuplicateContact } from "@/lib/aurora/operations";
import { draftInput, principalKey } from "@/lib/aurora/drafts";
import { sameFields } from "@/lib/aurora/save-record";
import { archiveName, privateStoragePath, verifyOriginal } from "@/lib/aurora/archive";
import { permittedAuroraRequest, privateTables } from "@/lib/aurora/scope";
const id = "10000000-0000-4000-8000-000000000001", workspace = "90000000-0000-4000-8000-000000000001";
describe("RH operation invariants", () => {
  it("counts Mexico calendar days and leaves historical unknowns explicit", () => {
    expect(mexicoDay(new Date("2026-12-28T05:59:00Z"))).toBe("2026-12-27");
    expect(stageDays(null)).toBeNull(); expect(stageDays("invalid")).toBeNull();
    expect(stageDays("2026-12-28T05:59:00Z", new Date("2026-12-28T06:01:00Z"))).toBe(1);
    expect(addCalendarDays("2026-12-27", 7)).toBe("2027-01-03");
  });
  it("limits contacts, avoids automatic merging and marks only current attachment presence", () => {
    expect(normalizedEmail(" A@Example.invalid ")).toBe("a@example.invalid"); expect(normalizedPhone("(55) 1234-5678")).toBe("5512345678");
    expect(validDuplicateContact("", "123")).toBe(false);
    expect(documentChecklist(["CV", "Identificación"], [{ id: "a", category: "Identificación" }, { id: "b", supersedes_id: "a", category: "CV" }])).toEqual([{ name: "CV", present: true }, { name: "Identificación", present: false }]);
  });
  it("rejects fabricated scope, stage age and malformed operations", () => {
    const base = { action: "candidate", id, updated_at: "2026-12-27T12:00:00Z", values: { stage: "entrevista", assigned_account_id: null, follow_up_on: "2026-12-28", vacancy_id: null } };
    expect(operationInput.safeParse(base).success).toBe(true);
    expect(operationInput.safeParse({ ...base, workspace_id: workspace }).success).toBe(false);
    expect(operationInput.safeParse({ ...base, values: { ...base.values, stage_entered_at: "2020-01-01" } }).success).toBe(false);
    expect(operationInput.safeParse({ action: "vacancy", id, updated_at: base.updated_at, values: { assigned_account_id: null, document_checklist: ["CV", "cv"] } }).success).toBe(false);
  });
  it("permits incomplete private drafts but denies privilege/record metadata injection", () => {
    const draft = { action: "save", resource: "candidates", record_id: null, record_version: null, request_id: id, revision: 0, payload: { full_name: "", email: "unfinished" } };
    expect(draftInput.safeParse(draft).success).toBe(true);
    expect(draftInput.safeParse({ ...draft, principal_key: "other" }).success).toBe(false);
    expect(draftInput.safeParse({ ...draft, payload: { ...draft.payload, workspace_id: workspace } }).success).toBe(false);
    expect(principalKey({ account_id: id, email: "client@example.invalid" })).toBe("account:" + id);
  });
  it("confirms saved nested fields independent of JSON property order", () => {
    expect(sameFields({ value: { a: 1, b: 2 }, extra: 0 }, { value: { b: 2, a: 1 } })).toBe(true);
    expect(sameFields({ value: { a: 1 } }, { value: { a: 2 } })).toBe(false);
  });
  it("validates original integrity and safe scoped archive names", () => {
    const bytes = new TextEncoder().encode("synthetic");
    expect(verifyOriginal(bytes, { size_bytes: bytes.length })).toHaveLength(64);
    expect(() => verifyOriginal(bytes, { size_bytes: bytes.length + 1 })).toThrow("tamaño");
    expect(() => verifyOriginal(bytes, { size_bytes: bytes.length, content_sha256: "0".repeat(64) })).toThrow("huella");
    expect(archiveName(id, "../../evil\\file.pdf")).not.toContain("..");
    expect(privateStoragePath(`documents/${workspace}/${id}.pdf`, workspace, id)).toBe(true);
    expect(privateStoragePath(`documents/another/${id}.pdf`, workspace, id)).toBe(false);
  });
  it("keeps viewer read-only except explicit own preferences/read-only exports", () => {
    for (const path of ["operations", "drafts", "documents", "legal/reviews"]) expect(permittedAuroraRequest("viewer", "POST", "/api/aurora/" + path)).toBe(false);
    for (const path of ["dossier/archive", "legal/bundle", "legal/favorites"]) expect(permittedAuroraRequest("viewer", "POST", "/api/aurora/" + path)).toBe(true);
    expect(permittedAuroraRequest("viewer", "DELETE", "/api/aurora/legal/bundle")).toBe(false);
    expect(privateTables.has("aurora_drafts")).toBe(true);
  });
});
