import { expect, test } from "@playwright/test";
import { addManual, lookup, prepare, submit } from "./helpers";

test.beforeEach(({ page }) => prepare(page));
test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "横にはみ出さない").toBe(true);
});

test("T-3-1〜T-3-4: メモと引用の追加、編集、削除", async ({ page }) => {
  await addManual(page, "本");
  await page.getByRole("link", { name: "引用を追加" }).click();
  await page.getByLabel("本文").fill("1行目\n2行目");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("alert")).toContainText("引用にはページ番号を入力してください");
  await expect(page.getByLabel("本文")).toHaveValue("1行目\n2行目");
  await page.getByLabel("ページ番号").fill("12");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("引用 ・ p. 12")).toBeVisible();
  expect(await page.locator(".notes .body").innerText()).toBe("1行目\n2行目");

  await page.getByRole("link", { name: "メモを追加" }).click();
  await page.getByLabel("本文").fill("メモです");
  await page.getByLabel("ページ番号").fill("位置185");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.locator(".notes li")).toHaveCount(2);
  await expect(page.getByText("メモ ・ 位置185", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "このメモを編集" }).click();
  await page.getByLabel("本文").fill("直したメモ");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("直したメモ")).toBeVisible();

  await page.getByRole("link", { name: "このメモを編集" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "削除" }).click();
  await expect(page.locator(".notes li")).toHaveCount(1);

  await page.getByRole("link", { name: "編集", exact: true }).click();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("メモ・引用1件も削除されます");
    void dialog.accept();
  });
  await page.getByRole("button", { name: "この本を削除" }).click();
  await expect(page.getByText("まだ本がありません。")).toBeVisible();
});

test("メモの応答が失われても入力が残り、再試行で二重にならない", async ({ page }) => {
  await addManual(page, "本");
  await page.route("**/notes", async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await page.getByRole("link", { name: "メモを追加" }).click();
  await page.getByLabel("本文").fill("大事なメモ");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByRole("alert")).toContainText("通信できませんでした");
  await expect(page.getByLabel("本文")).toHaveValue("大事なメモ");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.locator(".notes li")).toHaveCount(1);
});

test("T-3-6, T-3-7: 検索と絞り込みができ、詳細から戻っても条件が残る", async ({ page }) => {
  await addManual(page, "猫の本");
  await addManual(page, "犬の本");
  await page.goto("/");
  await page.getByRole("button", { name: "検索" }).click();
  await page.getByLabel("書名・著者名で検索").fill("猫");
  await expect(page.getByText("1冊見つかりました。")).toBeVisible();
  const year = (await page.getByLabel("記録日の年").locator("option").nth(1).getAttribute("value"))!;
  await page.getByLabel("記録日の年").selectOption(year);
  await expect(page).toHaveURL(new RegExp(`year=${year}`));
  await page.getByRole("link", { name: "猫の本" }).click();
  await page.getByRole("link", { name: "戻る" }).click();
  await page.getByRole("button", { name: "検索（絞り込み中）" }).click();
  await expect(page.getByLabel("書名・著者名で検索")).toHaveValue("猫");
  await expect(page.getByLabel("記録日の年")).toHaveValue(year);
  await expect(page.locator(".books li")).toHaveCount(1);
  await page.getByLabel("書名・著者名で検索").fill("鳥");
  await expect(page.getByText("条件に合う本がありません。")).toBeVisible();
  await page.getByLabel("書名・著者名で検索").fill("");
  await expect(page.locator(".books li")).toHaveCount(2);
});

test("T-3-9: 下部のバーから検索、本の追加、設定を開ける", async ({ page }) => {
  await addManual(page, "猫の本");
  await addManual(page, "犬の本");
  await page.goto("/");
  const add = page.getByRole("link", { name: "本を追加" });
  const box = (await add.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(1);

  await page.getByRole("button", { name: "検索" }).click();
  const input = page.getByLabel("書名・著者名で検索");
  await expect(input).toBeFocused();
  await input.fill("猫");
  await expect(page.locator(".books li")).toHaveCount(1);
  await page.getByRole("button", { name: "検索を閉じる" }).click();
  await expect(page.getByRole("button", { name: "検索（絞り込み中）" })).toBeFocused();
  await expect(page.locator(".books li")).toHaveCount(1);

  await page.getByRole("link", { name: "設定" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole("link", { name: "戻る" }).click();
  await add.click();
  await expect(page).toHaveURL(/\/add\/scan$/);
});

test("T-3-9: キーボードで隠れた分だけ検索欄を上げ、入力を終えると戻す", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "検索" }).click();
  const input = page.getByLabel("書名・著者名で検索");
  const bottom = () => page.getByRole("search").evaluate((e) => e.getBoundingClientRect().bottom);
  const height = page.viewportSize()!.height;
  expect(await bottom()).toBe(height - 12);
  // Chromiumにはソフトウェアキーボードがないため、見えている範囲が300px縮んだ状態を作る
  await page.evaluate(() => {
    Object.defineProperty(visualViewport!, "height", { value: innerHeight - 300 });
    visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect.poll(bottom).toBe(height - 300 - 8);
  // 高さが古い値のままでも、入力を終えたら元の位置に戻る
  await input.press("Enter");
  await expect(input).not.toBeFocused();
  await expect.poll(bottom).toBe(height - 12);
});

test("T-3-8: 連続モードの選択を覚え、登録後に読取画面へ戻る", async ({ page }) => {
  await lookup(page, [{ title: "1冊目", authors: null, publisher: null }]);
  await page.goto("/add/confirm?isbn=9784003101018");
  await expect(page.getByLabel("書名")).toHaveValue("1冊目");
  await page.getByLabel("登録後、続けて次の本を読み取る").check();
  await submit(page);
  await expect(page).toHaveURL(/\/add\/scan$/);
  await expect(page.getByText("「1冊目」を登録しました")).toBeVisible();
  await page.goto("/add/confirm?isbn=9784088725093");
  await expect(page.getByLabel("登録後、続けて次の本を読み取る")).toBeChecked();
});
