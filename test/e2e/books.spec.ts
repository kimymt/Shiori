import { chromium, expect, type Page, test } from "@playwright/test";
import type { Candidate } from "../../src/shared/api";
import { writeCamera } from "./camera";

const ISBN = "9784003101018";
const CAT: Candidate = { title: "吾輩は猫である", authors: "夏目 漱石", publisher: "岩波書店" };

async function setup(page: Page) {
  const url = test.info().project.use.baseURL!;
  await page.context().addCookies([{ name: "shiori_session", value: "e2e-session", url, httpOnly: true, secure: true, sameSite: "Lax" }]);
  // NDLには問い合わせない
  await page.route("**/api/lookup?*", (route) => route.fulfill({ json: { candidates: [] } }));
}
test.beforeEach(async ({ page }) => {
  await setup(page);
  await page.goto("/");
  await page.evaluate(async () => {
    const { csrf_token } = await (await fetch("/api/session")).json();
    const { books } = await (await fetch("/api/books")).json();
    for (const { id } of books) await fetch(`/api/books/${id}`, { method: "DELETE", headers: { "X-CSRF-Token": csrf_token } });
  });
});
test.afterEach(async ({ page }) => {
  if (!page.isClosed()) expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "横にはみ出さない").toBe(true);
});

const lookup = (page: Page, candidates: Candidate[], wait?: Promise<void>) =>
  page.route("**/api/lookup?*", async (route) => {
    await wait;
    await route.fulfill({ json: { candidates } });
  });
const submit = (page: Page) => page.getByRole("button", { name: "登録", exact: true }).click();
const count = async (page: Page) => {
  await page.goto("/");
  await expect(page.getByText("読み込んでいます。")).toBeHidden();
  return page.locator(".books li").count();
};
async function addManual(page: Page, title: string) {
  await page.goto("/add/manual");
  await page.getByLabel("書名").fill(title);
  await submit(page);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

test("T-2-5, T-2-7: 書誌がなければ手動で登録でき、編集と削除ができる", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("まだ本がありません。")).toBeVisible();
  await page.goto("/add/isbn");
  await page.getByLabel("ISBN").fill("4-00-310101-5");
  await page.getByRole("button", { name: "次へ" }).click();
  await expect(page.getByRole("alert")).toContainText("ISBNが正しくありません");
  await page.getByLabel("ISBN").fill("4-00-310101-4");
  await page.getByRole("button", { name: "次へ" }).click();
  await expect(page.getByText("書誌が見つかりませんでした")).toBeVisible();
  await expect(page.getByLabel("ISBN")).toHaveValue(ISBN);
  await submit(page);
  await expect(page.getByRole("alert")).toContainText("書名を入力してください");
  await page.getByLabel("書名").fill("手入力の本");
  await submit(page);
  await expect(page.getByRole("heading", { name: "手入力の本" })).toBeVisible();

  await page.getByRole("link", { name: "編集" }).click();
  await page.getByLabel("著者名").fill("著者A");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("著者A")).toBeVisible();

  await page.getByRole("link", { name: "編集" }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "この本を削除" }).click();
  await expect(page.getByLabel("書名")).toHaveValue("手入力の本");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "この本を削除" }).click();
  await expect(page.getByText("まだ本がありません。")).toBeVisible();
});

test("T-2-12: 書誌が届く前に入力した欄は上書きされない", async ({ page }) => {
  let release!: () => void;
  await lookup(page, [CAT], new Promise((resolve) => (release = resolve)));
  await page.goto(`/add/confirm?isbn=${ISBN}`);
  await expect(page.getByText("書誌を探しています")).toBeVisible();
  await page.getByLabel("書名").fill("自分で入れた書名");
  release();
  await expect(page.getByLabel("著者名")).toHaveValue("夏目 漱石");
  await expect(page.getByLabel("出版者")).toHaveValue("岩波書店");
  await expect(page.getByLabel("書名")).toHaveValue("自分で入れた書名");
});

test("T-2-12: 書誌の取得中でも登録できる", async ({ page }) => {
  await lookup(page, [CAT], new Promise(() => {}));
  await page.goto(`/add/confirm?isbn=${ISBN}`);
  await page.getByLabel("書名").fill("待たずに登録");
  await submit(page);
  await expect(page.getByRole("heading", { name: "待たずに登録" })).toBeVisible();
});

test("T-2-11: 候補が複数あれば、選んだものが入る", async ({ page }) => {
  await lookup(page, [CAT, { title: "別の候補", authors: null, publisher: "別の出版者" }]);
  await page.goto(`/add/confirm?isbn=${ISBN}`);
  await page.getByRole("button", { name: "別の候補" }).click();
  await expect(page.getByLabel("書名")).toHaveValue("別の候補");
  await expect(page.getByLabel("出版者")).toHaveValue("別の出版者");
});

test("T-2-6: 取得に失敗しても登録でき、再試行もできる", async ({ page }) => {
  let failed = false;
  await page.route("**/api/lookup?*", (route) => {
    if (failed) return route.fulfill({ json: { candidates: [CAT] } });
    failed = true;
    return route.fulfill({ status: 502, json: { error: { code: "lookup_failed", message: "x" } } });
  });
  await page.goto(`/add/confirm?isbn=${ISBN}`);
  await expect(page.getByText("書誌を取得できませんでした")).toBeVisible();
  await page.getByRole("button", { name: "書誌をもう一度探す" }).click();
  await expect(page.getByLabel("書名")).toHaveValue(CAT.title);
  await submit(page);
  await expect(page.getByRole("heading", { name: CAT.title })).toBeVisible();
});

test("T-2-9, T-2-10: 重複候補から既存の本を開くか、別の本として登録できる", async ({ page }) => {
  await addManual(page, "One Piece 1");
  await page.goto("/add/manual");
  await page.getByLabel("書名").fill("ｏｎｅ　ｐｉｅｃｅ１");
  await submit(page);
  await expect(page.getByText("同じ本が登録済みかもしれません")).toBeVisible();
  await page.getByRole("button", { name: "新しい本として登録" }).click();
  await expect(page.getByRole("heading", { name: "ｏｎｅ　ｐｉｅｃｅ１" })).toBeVisible();
  expect(await count(page)).toBe(2);

  await page.goto("/add/manual");
  await page.getByLabel("書名").fill("ONE PIECE1");
  await submit(page);
  await page.getByRole("button", { name: "この本を開く" }).last().click();
  await expect(page.getByRole("heading", { name: "One Piece 1" })).toBeVisible();
  expect(await count(page)).toBe(2);
});

test("保存後に応答が失われても入力が残り、再試行で二重登録にならない", async ({ page }) => {
  await page.route("**/api/books", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await page.goto("/add/manual");
  await page.getByLabel("書名").fill("応答が消えた本");
  await submit(page);
  await expect(page.getByRole("alert")).toContainText("通信できませんでした");
  await expect(page.getByLabel("書名")).toHaveValue("応答が消えた本");
  await submit(page);
  await expect(page.getByText("同じ本が登録済みかもしれません")).toBeVisible();
  expect(await count(page)).toBe(1);
});

test("T-2-8: 記録日の既定値は、日本時間0:30でも当日になる", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-03-01T15:30:00Z"));
  await page.goto("/add/manual");
  await expect(page.getByLabel("記録日")).toHaveValue("2027-03-02");
});

test("カメラが使えなければ、理由とISBN入力への道を示す", async ({ page }) => {
  await page.goto("/add/scan");
  await expect(page.getByRole("status")).toContainText("ISBNを入力してください");
  await page.getByRole("link", { name: "ISBNを入力" }).click();
  await expect(page).toHaveURL(/\/add\/isbn$/);
});

for (const [name, code] of [["T-2-1: 978のバーコードを読むと確認画面へ進む", ISBN], ["T-2-2: 192のバーコードは無視して案内する", "1920193004106"]] as const) {
  test(name, async ({ baseURL }, info) => {
    const camera = info.outputPath("camera.y4m");
    writeCamera(camera, code);
    const browser = await chromium.launch({
      executablePath: process.env.PW_CHROMIUM,
      args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${camera}`],
    });
    try {
      const page = await browser.newPage({ baseURL, viewport: { width: 375, height: 740 } });
      await setup(page);
      await lookup(page, [CAT]);
      await page.goto("/add/scan");
      if (code === ISBN) {
        await expect(page).toHaveURL(new RegExp(`/add/confirm\\?isbn=${ISBN}$`));
        await expect(page.getByLabel("書名")).toHaveValue(CAT.title);
      } else {
        await expect(page.getByRole("status")).toContainText("上段のバーコードを読んでください");
        await expect(page).toHaveURL(/\/add\/scan$/);
      }
    } finally {
      await browser.close();
    }
  });
}
