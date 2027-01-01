// 画面テスト用のサーバー。一時フォルダのD1とダミーの設定だけを使い、手元のデータと .dev.vars には触れない
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const port = process.argv[2];
const dir = mkdtempSync(join(tmpdir(), "shiori-e2e-"));
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" };
const vars = join(dir, "vars");
writeFileSync(vars, [
  `APP_ORIGIN=http://localhost:${port}`,
  "GITHUB_CLIENT_ID=dummy",
  "GITHUB_CLIENT_SECRET=dummy",
  "ALLOWED_GITHUB_USER_ID=1001",
  "SESSION_SECRET=dummy-session-secret-for-e2e-tests-only",
].join("\n"));

const d1 = (...args) => execFileSync("npx", ["wrangler", "d1", ...args, "--local", "--persist-to", dir], { env, stdio: "ignore" });
d1("migrations", "apply", "DB");
const hash = createHash("sha256").update("e2e-session").digest("hex");
d1("execute", "DB", "--command", `INSERT INTO sessions VALUES ('${hash}', 1001, 'e2e-csrf', '2027-01-01T00:00:00Z', '2999-01-01T00:00:00Z')`);

const server = spawn(
  "npx",
  ["wrangler", "dev", "--port", port, "--ip", "127.0.0.1", "--infer-origin-from-routes=false", "--persist-to", dir, "--env-file", vars],
  { env, stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => {
  rmSync(dir, { recursive: true, force: true });
  process.exit(code ?? 0);
});
