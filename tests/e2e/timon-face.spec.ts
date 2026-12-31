import { test } from "@playwright/test";
import { execFileSync } from "node:child_process";

test("Timón Face · filas, portadas y comparador de IA", async () => {
  test.skip(test.info().project.name !== "desktop" || process.env.AURORA_E2E_MODE === "qa", "La prueba local ya cubre siete anchos");
  test.setTimeout(240000);
  execFileSync(process.execPath, ["scripts/timon-filas.cjs"], { timeout: 220000, stdio: "inherit" });
});
