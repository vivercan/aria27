import { describe, expect, it } from "vitest";
import { ageState, healthSummary, type AuroraHealthResult } from "@/lib/aurora/health";
describe("health evidence age", () => {
  const now = Date.parse("2026-12-28T05:00:00Z");
  it("never treats absent, future or malformed evidence as healthy", () => {
    expect(ageState(null, 36, now)).toBe("pending");
    expect(ageState("bad", 36, now)).toBe("error");
    expect(ageState("2027-01-01", 36, now)).toBe("error");
  });
  it("distinguishes recent evidence from stale evidence", () => {
    expect(ageState("2026-12-28T04:00:00Z", 36, now)).toBe("ok");
    expect(ageState("2026-12-26T04:00:00Z", 36, now)).toBe("attention");
  });
});

describe("health panel summary",()=>{
  const result={app:{status:"ok"},library:{status:"ok"},backup:{status:"ok"}} as AuroraHealthResult;
  it("shows missing or failed section evidence in the collapsed panel",()=>{
    expect(healthSummary(null)).toBeNull();expect(healthSummary(result)).toBe("ok");
    expect(healthSummary({...result,library:{...result.library,status:"pending"}})).toBe("pending");
    expect(healthSummary({...result,backup:{...result.backup!,status:"attention"}})).toBe("attention");
    expect(healthSummary({...result,library:{...result.library,status:"error"}})).toBe("error");
  });
});
