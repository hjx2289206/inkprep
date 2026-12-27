import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  timeout: 30000,
  expect: { timeout: 5000 },
  use: {
    timezoneId: "Asia/Shanghai",
    baseURL: "http://127.0.0.1:3428",
    channel: "chrome",
    viewport: { width: 1180, height: 820 },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm exec tsx tests/e2e/server.ts",
    url: "http://127.0.0.1:3428",
    reuseExistingServer: false,
  },
});
