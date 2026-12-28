import { defineConfig } from "@playwright/test";
const mode = process.env.AURORA_E2E_MODE || "fixture";
if (!["fixture", "qa"].includes(mode)) throw new Error("AURORA_E2E_MODE must be fixture or qa");
const baseURL = process.env.AURORA_E2E_URL || "http://127.0.0.1:3100";
if (mode === "fixture" && !["localhost", "127.0.0.1"].includes(new URL(baseURL).hostname)) throw new Error("Fixtures may only run on loopback");
export default defineConfig({
  testDir: "./tests/e2e", timeout: 90_000, globalTimeout: 20 * 60_000,
  expect: { timeout: 15_000 }, fullyParallel: false, workers: 1,
  retries: 0, forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { outputFolder: "_local/playwright-report", open: "never" }], ["json", { outputFile: "_local/playwright-results.json" }]],
  outputDir: "_local/playwright-output",
  use: { baseURL, browserName: "chromium", serviceWorkers: "block", trace: mode === "qa" ? "off" : "retain-on-failure", screenshot: "only-on-failure", video: "off" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
    { name: "mobile-simulated", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "tablet-simulated", use: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true } },
  ],
  webServer: mode === "fixture" ? { command: "npm run start -- --hostname 127.0.0.1 --port 3100", url: new URL("/aurora-rh", baseURL).href, timeout: 120_000, reuseExistingServer: !process.env.CI, env: { NEXT_TELEMETRY_DISABLED: "1" } } : undefined,
});
