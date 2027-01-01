import { applyD1Migrations, reset } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";

const T = "2027-01-01T00:00:00Z";
const insertBook = (id: string, isbn13: string | null) =>
  env.DB.prepare(
    `INSERT INTO books (id, title, title_normalized, isbn13, recorded_on, created_at, updated_at) VALUES (?, 't', 't', ?, '2027-01-01', '${T}', '${T}')`,
  ).bind(id, isbn13).run();
const insertNote = (id: string, bookId: string, kind: string, page: string | null) =>
  env.DB.prepare(`INSERT INTO notes VALUES (?, ?, ?, '本文', ?, '${T}', '${T}')`).bind(id, bookId, kind, page).run();

it("ISBNの形式をDBでも検査する", async () => {
  await insertBook("a", "9784003101018");
  await insertBook("b", "9791034728398");
  await insertBook("c", null);
  for (const isbn of ["978400310101", "97840031010188", "978400310101X", "1920193004107", "", "978-400310101"]) {
    await expect(insertBook("x", isbn), isbn).rejects.toThrow(/CHECK/);
  }
});

it("T-3-2: ページ番号のない引用と、存在しない本へのメモをDBが拒否する", async () => {
  await insertBook("a", null);
  await expect(insertNote("n", "a", "quote", null)).rejects.toThrow(/CHECK/);
  await expect(insertNote("n", "a", "quote", " ")).rejects.toThrow(/CHECK/);
  await expect(insertNote("n", "none", "memo", null)).rejects.toThrow(/FOREIGN KEY/);
});

it("0002は既存の本とメモを残し、連動削除も保つ", async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS.slice(0, 1));
  await insertBook("a", null);
  await insertBook("b", null);
  await insertNote("n1", "a", "quote", "12");
  await insertNote("n2", "b", "memo", null);
  const dump = async () => [(await env.DB.prepare("SELECT * FROM books").all()).results, (await env.DB.prepare("SELECT * FROM notes").all()).results];
  const indexes = async () => (await env.DB.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name").all()).results;
  const before = [await dump(), await indexes()];

  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  expect([await dump(), await indexes()]).toEqual(before);
  expect((await env.DB.prepare("PRAGMA foreign_key_check").all()).results).toEqual([]);
  await env.DB.prepare("DELETE FROM books WHERE id = 'a'").run();
  expect(await env.DB.prepare("SELECT id FROM notes").first("id")).toBe("n2");
});
