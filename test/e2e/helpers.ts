import { expect, type Page, test } from "@playwright/test";
import type { Candidate } from "../../src/shared/api";

export async function setup(page: Page) {
  const url = test.info().project.use.baseURL!;
  await page.context().addCookies([{ name: "shiori_session", value: "e2e-session", url, httpOnly: true, secure: true, sameSite: "Lax" }]);
  // NDLには問い合わせない
  await page.route("**/api/lookup?*", (route) => route.fulfill({ json: { candidates: [] } }));
}
/** ログイン済みにして、前のテストの本を消す */
export async function prepare(page: Page) {
  await setup(page);
  await page.goto("/");
  await page.evaluate(async () => {
    const { csrf_token } = await (await fetch("/api/session")).json();
    const { books } = await (await fetch("/api/books")).json();
    for (const { id } of books) await fetch(`/api/books/${id}`, { method: "DELETE", headers: { "X-CSRF-Token": csrf_token } });
  });
}

export const lookup = (page: Page, candidates: Candidate[], wait?: Promise<void>) =>
  page.route("**/api/lookup?*", async (route) => {
    await wait;
    await route.fulfill({ json: { candidates } });
  });
export const submit = (page: Page) => page.getByRole("button", { name: "登録", exact: true }).click();
export const count = async (page: Page) => {
  await page.goto("/");
  await expect(page.getByText("読み込んでいます。")).toBeHidden();
  return page.locator(".books li").count();
};
export async function addManual(page: Page, title: string) {
  await page.goto("/add/manual");
  await page.getByLabel("書名").fill(title);
  await submit(page);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}
