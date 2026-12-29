import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

export const OCR_WORKER_AUDIENCE = "https://aurora.jjcrm27.com/api/aurora/legal/ocr-worker";
export const OCR_WORKFLOW_REF = "vivercan/aria27/.github/workflows/aurora-legal-ocr-oidc.yml@refs/heads/main";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"), { timeoutDuration: 5000, cooldownDuration: 30000 });
const subjects = new Set([
  "repo:vivercan/aria27:ref:refs/heads/main",
  "repo:vivercan@223209888/aria27@1112107232:ref:refs/heads/main",
]);
export type OcrIdentity = { runKey: string; jti: string; trigger: "manual" | "schedule" };

/** Signature and registered claims are verified by JOSE before authorization. */
export async function verifyOcrIdentity(token: string, resolver: JWTVerifyGetKey = keys): Promise<OcrIdentity> {
  if (!token || token.length > 16000) throw new Error("invalid_worker_identity");
  const { payload } = await jwtVerify(token, resolver, {
    algorithms: ["RS256"], issuer, audience: OCR_WORKER_AUDIENCE,
    requiredClaims: ["sub", "exp", "iat", "nbf", "jti"],
    maxTokenAge: "5 minutes", clockTolerance: 5,
  });
  if (payload.aud !== OCR_WORKER_AUDIENCE || !subjects.has(payload.sub!) || payload.repository !== "vivercan/aria27" ||
      payload.repository_id !== "1112107232" || payload.repository_owner_id !== "223209888" ||
      payload.repository_owner !== "vivercan" || payload.ref !== "refs/heads/main" ||
      payload.ref_type !== "branch" || payload.workflow_ref !== OCR_WORKFLOW_REF ||
      payload.runner_environment !== "github-hosted" ||
      !["workflow_dispatch", "schedule"].includes(String(payload.event_name)) ||
      (payload.job_workflow_ref !== undefined && payload.job_workflow_ref !== OCR_WORKFLOW_REF) ||
      typeof payload.run_id !== "string" || !/^[1-9][0-9]{0,19}$/.test(payload.run_id) ||
      typeof payload.run_attempt !== "string" || !/^[1-9][0-9]{0,5}$/.test(payload.run_attempt) ||
      typeof payload.jti !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(payload.jti) ||
      !Number.isFinite(payload.exp) || !Number.isFinite(payload.iat) ||
      payload.exp! - payload.iat! > 600) throw new Error("invalid_worker_identity");
  return { runKey: "github-ocr-" + payload.run_id + "-" + payload.run_attempt, jti: payload.jti,
    trigger: payload.event_name === "schedule" ? "schedule" : "manual" };
}
