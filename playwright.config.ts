import { defineConfig } from "@playwright/test";

const port = 8797;

export default defineConfig({
  testDir: "test/e2e",
  outputDir: "node_modules/.cache/e2e-results",
  workers: 1, // 1つのDBを使うため、順に実行する
  timeout: 20_000,
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 375, height: 740 },
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    // 導入済みの別の版のChromiumを使うときに指定する
    launchOptions: { executablePath: process.env.PW_CHROMIUM },
  },
  webServer: {
    command: `node test/e2e/server.mjs ${port}`,
    url: `http://localhost:${port}/login`,
    timeout: 60_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
