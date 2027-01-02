import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Book, BookDetail, BookListResponse, Note } from "../../src/shared/api";
import { csrfToken, login, ORIGIN, request } from "./helpers";

let headers: Record<string, string>;
let bookId: string;
const call = (method: string, path: string, body?: unknown) =>
  request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
const addBook = async (input: object) => (await (await call("POST", "/api/books", { recorded_on: "2027-01-01", ...input })).json<Book>()).id;

beforeEach(async () => {
  const cookie = (await login()).cookie!;
  headers = { Cookie: cookie, Origin: ORIGIN, "X-CSRF-Token": await csrfToken(cookie) };
  vi.restoreAllMocks();
  bookId = await addBook({ title: "本" });
});

describe("メモ・引用", () => {
  const notes = async () => (await (await call("GET", `/api/books/${bookId}`)).json<BookDetail>()).notes;

  it("T-3-1, T-3-3: ページ番号なしのメモを、改行を保って追加できる", async () => {
    const response = await call("POST", `/api/books/${bookId}/notes`, { kind: "memo", body: "  1行目\n\n  3行目\n", page: "" });
    expect(response.status).toBe(201);
    const note = await response.json<Note>();
    expect(note).toMatchObject({ kind: "memo", body: "1行目\n\n  3行目", page: null });
    expect(await notes()).toEqual([note]);
  });

  it("T-3-2: ページ番号のない引用と、不正な入力を拒否する", async () => {
    for (const body of [{ kind: "quote", body: "x" }, { kind: "quote", body: "x", page: " " }, { kind: "memo", body: " \n" }, { kind: "x", body: "x" }, { kind: "memo", body: 1 }, { kind: "memo", body: "x", page: 1 }, null]) {
      expect((await call("POST", `/api/books/${bookId}/notes`, body)).status).toBe(400);
    }
    expect(await notes()).toEqual([]);
    expect((await call("POST", "/api/books/none/notes", { kind: "memo", body: "x" })).status).toBe(404);
  });

  it("T-3-11: 1MBを超える要求は、理由を示して拒否する", async () => {
    const response = await call("POST", `/api/books/${bookId}/notes`, { kind: "memo", body: "あ".repeat(400_000) });
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: { code: "too_large", message: expect.stringContaining("1MB") } });
    expect(await notes()).toEqual([]);
    expect((await call("POST", `/api/books/${bookId}/notes`, { kind: "memo", body: "あ".repeat(300_000) })).status).toBe(201);
  });

  it("T-3-3: 編集と削除ができ、ページのないメモを引用には変えられない", async () => {
    const note = await (await call("POST", `/api/books/${bookId}/notes`, { kind: "memo", body: "x" })).json<Note>();
    expect((await call("PATCH", `/api/notes/${note.id}`, { kind: "quote" })).status).toBe(400);
    const updated = await call("PATCH", `/api/notes/${note.id}`, { kind: "quote", page: "xii", book_id: "other" });
    expect(await updated.json()).toMatchObject({ id: note.id, kind: "quote", body: "x", page: "xii", created_at: note.created_at });
    expect(await env.DB.prepare("SELECT book_id FROM notes").first("book_id")).toBe(bookId);
    expect((await call("DELETE", `/api/notes/${note.id}`)).status).toBe(204);
    expect(await notes()).toEqual([]);
    for (const method of ["PATCH", "DELETE"]) expect((await call(method, `/api/notes/${note.id}`, {})).status).toBe(404);
  });
});

describe("一覧の検索と絞り込み", () => {
  const titles = async (query: string) => {
    const response = await call("GET", `/api/books?${new URLSearchParams(query)}`);
    return (await response.json<BookListResponse>()).books.map((b) => b.title);
  };
  beforeEach(async () => {
    await call("DELETE", `/api/books/${bookId}`);
    await addBook({ title: "Ｏｎｅ　Ｐｉｅｃｅ 1", authors: "尾田 栄一郎", recorded_on: "2026-01-31" });
    await addBook({ title: "100%の_本", recorded_on: "2026-12-01" });
    await addBook({ title: "猫", authors: "夏目 漱石", recorded_on: "2027-01-01" });
  });

  it("T-3-6: 書名と著者名を、表記の違いを無視して部分一致で探す", async () => {
    expect(await titles("q=one piece")).toEqual(["Ｏｎｅ　Ｐｉｅｃｅ 1"]);
    for (const q of ["夏目", "夏目漱石", "夏目 漱石", "夏目　漱石", "目 漱"]) expect(await titles(`q=${q}`), q).toEqual(["猫"]);
    expect(await titles("q=%")).toEqual(["100%の_本"]);
    expect(await titles("q=_")).toEqual(["100%の_本"]);
    expect(await titles("q=なし")).toEqual([]);
    expect(await titles("q= ")).toHaveLength(3);
  });

  it("T-3-7: 年と月で絞り込み、検索と組み合わせられる", async () => {
    expect(await titles("year=2026")).toEqual(["100%の_本", "Ｏｎｅ　Ｐｉｅｃｅ 1"]);
    expect(await titles("year=2026&month=1")).toEqual(["Ｏｎｅ　Ｐｉｅｃｅ 1"]);
    expect(await titles("year=2026&month=12")).toEqual(["100%の_本"]);
    expect(await titles("year=2027&q=one")).toEqual([]);
    for (const query of ["month=1", "year=26", "year=2026&month=13", "year=2026&month=0"]) {
      expect((await call("GET", `/api/books?${query}`)).status, query).toBe(400);
    }
    expect((await (await call("GET", "/api/books?year=2026")).json<BookListResponse>()).years).toEqual(["2027", "2026"]);
  });
});
