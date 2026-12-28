import { beforeEach, describe, expect, it, vi } from "vitest";
const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/aurora/client", () => ({ auroraRequest: request }));
import { saveAuroraRecord } from "@/lib/aurora/save-record";
const id = "10000000-0000-4000-8000-000000000001";
beforeEach(() => { request.mockReset(); });
describe("Recovery after a lost save response", () => {
  it("confirms committed fields by scoped readback without a second write", async () => {
    request.mockRejectedValueOnce(new TypeError("Connection lost")).mockResolvedValueOnce({ item: { id, full_name: "Synthetic" } });
    expect(await saveAuroraRecord("candidates", { full_name: "Synthetic" }, id)).toEqual({ item: { id, full_name: "Synthetic" }, recovered: true });
    expect(request).toHaveBeenCalledTimes(2); expect(request.mock.calls[0][1].headers).toEqual({ "X-Aurora-Request-Id": id }); expect(request.mock.calls[1][0]).toBe("/api/aurora/candidates?id=" + id);
  });
  it("does not claim success if committed fields differ or the check cannot connect", async () => {
    request.mockRejectedValueOnce(new TypeError("Connection lost")).mockResolvedValueOnce({ item: { id, full_name: "Different" } });
    await expect(saveAuroraRecord("people", { full_name: "Synthetic" }, id)).rejects.toThrow("No se confirmó el guardado");
    request.mockRejectedValue(new TypeError("Offline"));
    await expect(saveAuroraRecord("people", { full_name: "Synthetic" }, id)).rejects.toThrow("mismo registro");
  });
  it("retains the original optimistic revision when editing and checks that record", async () => {
    request.mockRejectedValueOnce(new Error("Lost response")).mockResolvedValueOnce({ item: { id, full_name: "Synthetic" } });
    await saveAuroraRecord("people", { full_name: "Synthetic" }, crypto.randomUUID(), { id, updated_at: "2026-12-27T12:00:00Z" });
    expect(request.mock.calls[0][1].method).toBe("PATCH"); expect(JSON.parse(request.mock.calls[0][1].body).updated_at).toBe("2026-12-27T12:00:00Z"); expect(request.mock.calls[1][0]).toBe("/api/aurora/people?id=" + id);
  });
});
