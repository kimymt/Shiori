import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { addManual, prepare } from "./helpers";

test.beforeEach(({ page }) => prepare(page));

test("PCではファイルをダウンロードする", async ({ page }) => {
  await addManual(page, "書き出す本");
  await page.goto("/settings");
  for (const [label, extension] of [["CSVを書き出す", "csv"], ["JSONを書き出す", "json"]] as const) {
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: label }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toMatch(new RegExp(`^shiori-export-\\d{8}-\\d{6}\\.${extension}$`));
    expect(await readFile(await file.path(), "utf-8")).toContain("書き出す本");
  }
});

test.describe("タッチ操作の端末", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("準備してから共有シートを開き、閉じてもやり直せる", async ({ page }) => {
    // 共有シートは自動操作できないため、呼び出しだけを差し替える
    await page.addInitScript(() => {
      const shared: string[] = [];
      Object.assign(window, { shared });
      navigator.canShare = () => true;
      navigator.share = async (data) => {
        shared.push(`${data!.files![0]!.name} ${navigator.userActivation.isActive}`);
        if (shared.length === 1) throw new DOMException("closed", "AbortError");
      };
    });
    await page.goto("/settings");
    await page.getByRole("button", { name: "CSVを書き出す" }).click();
    const share = page.getByRole("button", { name: "保存・共有" });
    await share.click();
    await expect(page.getByRole("alert")).toBeHidden();
    await share.click();
    await expect(page.getByText("共有シートの操作が終わりました。")).toBeVisible();
    const shared = await page.evaluate(() => (window as unknown as { shared: string[] }).shared);
    expect(shared).toHaveLength(2);
    for (const entry of shared) expect(entry).toMatch(/^shiori-export-\d{8}-\d{6}\.csv true$/);
    await expect(page.getByRole("heading", { name: "設定" })).toBeVisible();
  });
});

test("通信に失敗したら、エラーを表示してやり直せる", async ({ page }) => {
  await page.goto("/settings");
  await page.route("**/api/export.csv", (route) => route.abort(), { times: 1 });
  await page.getByRole("button", { name: "CSVを書き出す" }).click();
  await expect(page.getByRole("alert")).toContainText("通信できませんでした");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSVを書き出す" }).click();
  await downloading;
  await expect(page.getByRole("alert")).toBeHidden();
});
