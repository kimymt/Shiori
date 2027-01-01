import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // 手元の .dev.vars に左右されないよう、すべての値を固定する
        bindings: {
          APP_ORIGIN: "https://shiori.test",
          GITHUB_CLIENT_ID: "test-client-id",
          GITHUB_CLIENT_SECRET: "test-client-secret",
          ALLOWED_GITHUB_USER_ID: "1001",
          SESSION_SECRET: "test-session-secret-0123456789abcdef",
          TEST_MIGRATIONS: await readD1Migrations("./migrations"),
        },
      },
    })),
  ],
  test: { include: ["test/**/*.test.ts"], setupFiles: ["./test/worker/setup.ts"], restoreMocks: true },
});
