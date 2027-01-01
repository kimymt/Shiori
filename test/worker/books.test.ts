import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Book, BookDetail, BookListResponse, DuplicatesResponse } from "../../src/shared/api";
import { csrfToken, login, ORIGIN, request } from "./helpers";

let headers: Record<string, string>;
beforeEach(async () => {
  const cookie = (await login()).cookie!;
  headers = { Cookie: cookie, Origin: ORIGIN, "X-CSRF-Token": await csrfToken(cookie) };
  vi.restoreAllMocks();
});

const call = (method: string, path: string, body?: unknown) =>
  request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
const add = async (input: object): Promise<Book> => {
  const response = await call("POST", "/api/books", { recorded_on: "2027-01-01", ...input });
  expect(response.status).toBe(201);
  return response.json();
};
const addNote = (bookId: string, kind: string, page: string | null) =>
  env.DB.prepare("INSERT INTO notes VALUES (?, ?, ?, '本文', ?, '2027-01-01T00:00:00Z', '2027-01-01T00:00:00Z')")
    .bind(crypto.randomUUID(), bookId, kind, page).run();

describe("登録", () => {
  it("T-2-3, T-2-7: ISBN-10を変換して保存し、書名だけでも登録できる", async () => {
    const book = await add({ title: "吾輩は猫である", isbn13: "4-00-310101-4", authors: "夏目 漱石", metadata_source: "ndl" });
    const detail = await (await call("GET", `/api/books/${book.id}`)).json<BookDetail>();
    expect(detail).toEqual({ ...book, isbn13: "9784003101018", metadata_source: "ndl", notes: [] });
    expect(detail.created_at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    expect(await add({ title: "ZINE" })).toMatchObject({ isbn13: null, authors: null, metadata_source: "manual" });
  });

  it("T-2-4, T-2-7: 不正な入力は400になり、保存しない", async () => {
    for (const body of [{}, { title: "", recorded_on: "2027-01-01" }, { title: "x", recorded_on: "2027-01-01", isbn13: "9784003101019" }, [], "x"]) {
      expect((await call("POST", "/api/books", body)).status).toBe(400);
    }
    expect((await request("/api/books", { method: "POST", headers, body: "{" })).status).toBe(400);
    expect((await (await call("GET", "/api/books")).json<BookListResponse>()).books).toEqual([]);
  });
});

describe("重複候補", () => {
  const find = async (query: string) => (await (await call("GET", `/api/books/duplicates?${query}`)).json<DuplicatesResponse>()).books.map((b) => b.id);

  it("T-2-9, T-2-10: ISBNか正規化した書名が一致する本を返し、別の本としても登録できる", async () => {
    const a = await add({ title: "Ｏｎｅ　Ｐｉｅｃｅ 1", isbn13: "9784088725093" });
    await add({ title: "別の本" });
    expect(await find("isbn=4088725093")).toEqual([a.id]);
    expect(await find(`title=${encodeURIComponent("one piece1")}`)).toEqual([a.id]);
    const b = await add({ title: "新版", isbn13: "9784088725093" });
    expect(await find("isbn=9784088725093")).toEqual([b.id, a.id]);
  });

  it("条件が空なら候補を返さず、ISBNのない本どうしを重複とみなさない", async () => {
    await add({ title: "ISBNなし" });
    expect(await find("")).toEqual([]);
    expect(await find("isbn=&title=")).toEqual([]);
    expect((await call("GET", "/api/books/duplicates?isbn=123")).status).toBe(400);
  });
});

it("T-3-5: 記録日の新しい順、同じ日は登録の新しい順に並び、件数が付く", async () => {
  const old = await add({ title: "古い", recorded_on: "2026-12-31" });
  const first = await add({ title: "先" });
  const second = await add({ title: "後" });
  await addNote(first.id, "memo", null);
  await addNote(first.id, "quote", "12");
  const { books } = await (await call("GET", "/api/books")).json<BookListResponse>();
  expect(books.map((b) => [b.id, b.note_count])).toEqual([[second.id, 0], [first.id, 2], [old.id, 0]]);
});

it("送った項目だけを更新し、重複判定用の書名も作り直す", async () => {
  const book = await add({ title: "旧題", authors: "著者", isbn13: "9784003101018" });
  const response = await call("PATCH", `/api/books/${book.id}`, { title: "新 題", authors: "", id: "x", created_at: "x" });
  expect(await response.json()).toMatchObject({ id: book.id, title: "新 題", authors: null, isbn13: "9784003101018", created_at: book.created_at });
  expect(await env.DB.prepare("SELECT title_normalized FROM books").first("title_normalized")).toBe("新題");
  expect((await call("PATCH", `/api/books/${book.id}`, { title: " " })).status).toBe(400);
  expect((await call("PATCH", "/api/books/none", { title: "x" })).status).toBe(404);
});

it("T-3-4: 本を削除すると、その本のメモと引用だけが消える", async () => {
  const a = await add({ title: "A" });
  const b = await add({ title: "B" });
  await addNote(a.id, "memo", null);
  await addNote(b.id, "memo", null);
  expect((await call("DELETE", `/api/books/${a.id}`)).status).toBe(204);
  expect((await env.DB.prepare("SELECT book_id FROM notes").all()).results).toEqual([{ book_id: b.id }]);
  expect((await call("GET", `/api/books/${a.id}`)).status).toBe(404);
  expect((await call("DELETE", `/api/books/${a.id}`)).status).toBe(404);
});

it("SQLの記号を含む入力を、文字として保存する", async () => {
  const title = `'); DROP TABLE books; -- "%_`;
  expect((await add({ title })).title).toBe(title);
});
