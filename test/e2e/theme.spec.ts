import { expect, type Page, test } from "@playwright/test";
import { addManual, lookup, prepare } from "./helpers";

/** 表示中の文字のうち、背景とのコントラスト比が4.5未満のものを返す */
const lowContrast = (page: Page) =>
  page.evaluate(() => {
    const parse = (color: string) => (color.match(/[\d.]+/g) ?? []).map(Number);
    const luminance = (rgb: number[]) =>
      rgb.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const background = (element: Element | null): number[] => {
      for (let e = element; e; e = e.parentElement) {
        const color = parse(getComputedStyle(e).backgroundColor);
        if ((color[3] ?? 1) === 1) return color;
      }
      return [255, 255, 255];
    };
    return [...document.querySelectorAll("body *")].flatMap((e) => {
      const hasText = [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()) || e.matches("input, textarea, select");
      if (!hasText || e.matches(":disabled, script") || !e.checkVisibility()) return [];
      const color = getComputedStyle(e, e.matches(":placeholder-shown") ? "::placeholder" : null).color;
      const [a, b] = [luminance(parse(color)), luminance(background(e))].sort((x, y) => y - x);
      const ratio = (a! + 0.05) / (b! + 0.05);
      return ratio < 4.5 ? [`${e.tagName} ${e.textContent!.slice(0, 20)} ${ratio.toFixed(2)}`] : [];
    });
  });

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK = "rgb(25, 26, 27)";

for (const colorScheme of ["light", "dark"] as const) {
  test(`T-5-4: ${colorScheme} で全画面の文字を読める`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await prepare(page);
    await addManual(page, "本");
    const detail = new URL(page.url()).pathname;
    await page.getByRole("link", { name: "引用を追加" }).click();
    await page.getByRole("button", { name: "保存" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await lowContrast(page), "入力エラー").toEqual([]);
    await page.getByLabel("本文").fill("引用");
    await page.getByLabel("ページ番号").fill("1");
    await page.getByRole("button", { name: "保存" }).click();
    await expect(page.locator(".notes .key")).toHaveText("p. 1");

    await lookup(page, [{ title: "候補1", authors: "A", publisher: null }, { title: "候補2", authors: "B", publisher: null }]);
    for (const path of ["/", detail, `${detail}/edit`, "/add/scan", "/add/isbn", "/add/confirm?isbn=9784003101018", "/settings", "/login", "/forbidden"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect((await background(page)) === DARK, path).toBe(colorScheme === "dark");
      expect(await lowContrast(page), path).toEqual([]);
    }
    await page.goto("/");
    await page.getByRole("button", { name: "検索" }).click();
    await page.getByRole("group", { name: "記録日の年" }).getByRole("button").nth(1).click();
    await expect(page.getByRole("button", { name: "条件を解除" })).toBeVisible();
    expect(await lowContrast(page), "検索欄").toEqual([]);
    await page.goto("/add/manual");
    await page.getByLabel("書名").fill("本");
    await page.getByRole("button", { name: "登録", exact: true }).click();
    await expect(page.getByText("同じ本が登録済みかもしれません")).toBeVisible();
    expect(await lowContrast(page), "重複候補").toEqual([]);
  });
}

test("T-5-4: 開いている間に端末の設定が変わると、すぐに切り替わり入力も残る", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await prepare(page);
  await page.goto("/add/manual");
  await page.getByLabel("書名").fill("入力中");
  expect(await background(page)).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background(page)).toBe(DARK);
  await expect(page.getByLabel("書名")).toHaveValue("入力中");
});

for (const [colorScheme, color] of [["light", "rgb(248, 190, 38)"], ["dark", DARK]] as const) {
  test(`T-5-5: ${colorScheme} で上端の帯が、スクロールした内容の上に残る`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await prepare(page);
    for (let n = 1; n <= 15; n++) await addManual(page, `本${n}`);
    await page.goto("/");
    await expect(page.locator(".books li")).toHaveCount(15);
    await page.evaluate(() => scrollTo(0, 150));
    expect(await page.evaluate(() => scrollY)).toBe(150);
    // iOSは上端の中央、4px下にある固定要素の背景色を、時計の背景に使う。疑似要素は対象にならない
    const band = await page.evaluate(() => {
      const e = document.elementFromPoint(innerWidth / 2, 4)!;
      const { width, height, top } = e.getBoundingClientRect();
      return { name: e.className, position: getComputedStyle(e).position, color: getComputedStyle(e).backgroundColor, full: width === innerWidth, top, height };
    });
    expect(band).toEqual({ name: "band", position: "fixed", color, full: true, top: 0, height: 12 });
  });
}

test("T-5-5: ログイン前の画面にも上端の帯がある", async ({ page }) => {
  for (const path of ["/login", "/forbidden"]) {
    await page.goto(path);
    await expect(page.locator(".band")).toHaveCSS("position", "fixed");
  }
});
