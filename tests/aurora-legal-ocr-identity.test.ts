import { beforeAll, describe, expect, it } from "vitest";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { OCR_WORKER_AUDIENCE, OCR_WORKFLOW_REF, verifyOcrIdentity } from "../src/lib/aurora/legal-ocr-identity";

let privateKey: CryptoKey;
let resolver: ReturnType<typeof createLocalJWKSet>;
beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  resolver = createLocalJWKSet({ keys: [{ ...await exportJWK(pair.publicKey), kid: "synthetic", alg: "RS256", use: "sig" }] });
});
const claims = () => {
  const now = Math.floor(Date.now() / 1000);
  return { iss: "https://token.actions.githubusercontent.com", aud: OCR_WORKER_AUDIENCE,
    sub: "repo:vivercan/aria27:ref:refs/heads/main", iat: now, nbf: now, exp: now + 300, jti: "synthetic-token",
    repository: "vivercan/aria27", repository_id: "1112107232", repository_owner: "vivercan", repository_owner_id: "223209888",
    ref: "refs/heads/main", ref_type: "branch", workflow_ref: OCR_WORKFLOW_REF, runner_environment: "github-hosted",
    event_name: "workflow_dispatch", run_id: "1234", run_attempt: "1" };
};
async function signed(overrides: Record<string, unknown> = {}) {
  return new SignJWT({ ...claims(), ...overrides }).setProtectedHeader({ alg: "RS256", kid: "synthetic" }).sign(privateKey);
}
describe("official OCR GitHub identity", () => {
  it("accepts only verified main workflow identity", async () => {
    await expect(verifyOcrIdentity(await signed(), resolver)).resolves.toEqual({ runKey: "github-ocr-1234-1", jti: "synthetic-token", trigger: "manual" });
  });
  it("accepts the immutable subject only with matching immutable claims", async () => {
    await expect(verifyOcrIdentity(await signed({ sub: "repo:vivercan@223209888/aria27@1112107232:ref:refs/heads/main" }), resolver)).resolves.toMatchObject({ runKey: "github-ocr-1234-1" });
  });
  it.each([
    { iss: "https://example.invalid" }, { aud: "other-service" }, { aud: [OCR_WORKER_AUDIENCE, "other-service"] }, { repository_id: "1112107233" },
    { repository_owner_id: "7" }, { repository: "attacker/aria27" }, { ref: "refs/heads/feature" },
    { sub: "repo:vivercan/aria27:pull_request" }, { workflow_ref: "vivercan/aria27/.github/workflows/ci.yml@refs/heads/main" },
    { event_name: "pull_request" }, { runner_environment: "self-hosted" }, { run_id: "1/../../2" },
    { jti: "" }, { job_workflow_ref: "other/reusable.yml@main" },
    { exp: Math.floor(Date.now() / 1000) - 20 }, { nbf: Math.floor(Date.now() / 1000) + 100 },
    { iat: Math.floor(Date.now() / 1000) - 700 }, { exp: Math.floor(Date.now() / 1000) + 7200 },
  ])("rejects mismatched, expired or wrong execution claims %j", async override => {
    await expect(verifyOcrIdentity(await signed(override), resolver)).rejects.toThrow();
  });
  it("rejects a token signed by an untrusted issuer key", async () => {
    const other = await generateKeyPair("RS256");
    const token = await new SignJWT(claims()).setProtectedHeader({ alg: "RS256", kid: "synthetic" }).sign(other.privateKey);
    await expect(verifyOcrIdentity(token, resolver)).rejects.toThrow();
  });
});
