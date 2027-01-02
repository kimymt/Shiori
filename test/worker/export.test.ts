import { env } from "cloudflare:workers";
import { beforeEach, expect, it, vi } from "vitest";
import { login, request } from "./helpers";

let headers: Record<string, string>;
beforeEach(async () => {
  headers = { Cookie: (await login()).cookie! };
  vi.restoreAllMocks();
});

const T = "2027-01-01T00:00:00Z";
const addBook = (id: string, title: string, recordedOn: string, rest: Partial<Record<"authors" | "isbn13" | "publisher", string>> = {}) =>
  env.DB.prepare(
    `INSERT INTO books (id, title, title_normalized, authors, isbn13, recorded_on, publisher, metadata_source, created_at, updated_at) VALUES (?, ?, 'x', ?, ?, ?, ?, 'ndl', '${T}', '${T}')`,
  ).bind(id, title, rest.authors ?? null, rest.isbn13 ?? null, recordedOn, rest.publisher ?? null).run();
const addNote = (id: string, bookId: string, kind: string, body: string, page: string | null, createdAt = T) =>
  env.DB.prepare("INSERT INTO notes VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, bookId, kind, body, page, createdAt, createdAt).run();

/** RFC 4180の読み取り。出力を別の実装で読み戻して確かめる */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const row = rows.at(-1)!;
    const append = (value: string) => (row[row.length - 1] += value);
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') append(text[i++]!);
      else if (c === '"') quoted = false;
      else append(c);
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push("");
    else if (c === "\r" && text[i + 1] === "\n") { rows.push([""]); i++; }
    else append(c);
  }
  expect(rows.pop()).toEqual([""]); // 最後の行も改行で終わる
  return rows;
}

it("T-4-1, T-4-2, T-4-7: JSONは定義どおりの構造で全件を含み、値のない項目はnullになる", async () => {
  await addBook("old", "古い本", "2026-01-01");
  await addBook("new", "新しい本", "2027-01-01", { authors: "A / B", isbn13: "9784003101018", publisher: "P" });
  await addNote("n2", "new", "memo", "後", null, "2027-01-02T00:00:00Z");
  await addNote("n1", "new", "quote", "先\n改行", "12");
  const response = await request("/api/export.json", { headers });
  expect(response.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
  const text = await response.text();
  expect(JSON.parse(text)).toEqual({
    format: "shiori-export",
    version: 1,
    exported_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/),
    timezone: "Asia/Tokyo",
    book_count: 2,
    books: [
      {
        id: "new", title: "新しい本", authors: "A / B", isbn13: "9784003101018", recorded_on: "2027-01-01", publisher: "P", format: null, kind: null,
        metadata_source: "ndl", created_at: T, updated_at: T,
        notes: [
          { id: "n1", kind: "quote", body: "先\n改行", page: "12", created_at: T, updated_at: T },
          { id: "n2", kind: "memo", body: "後", page: null, created_at: "2027-01-02T00:00:00Z", updated_at: "2027-01-02T00:00:00Z" },
        ],
      },
      {
        id: "old", title: "古い本", authors: null, isbn13: null, recorded_on: "2026-01-01", publisher: null, format: null, kind: null,
        metadata_source: "ndl", created_at: T, updated_at: T, notes: [],
      },
    ],
  });
  const session = (await env.DB.prepare("SELECT id_hash, csrf_token FROM sessions").first<Record<string, string>>())!;
  const csv = await (await request("/api/export.csv", { headers })).text();
  for (const secret of Object.values(session)) expect(text + csv).not.toContain(secret);
});

it("T-4-3〜T-4-6: CSVはBOMとCRLFを使い、特殊な文字と数式を正しく扱う", async () => {
  const body = 'カンマ, "引用符"\n改行\r\nCRLF';
  await addBook("b1", "=1+1", "2027-01-02", { authors: "@a", isbn13: "9784003101018", publisher: "+p" });
  await addNote("n1", "b1", "quote", body, "-1");
  await addNote("n2", "b1", "memo", "=HYPERLINK(\"x\")", null);
  await addNote("n3", "b1", "memo", "途中の=は変えない", null);
  await addBook("b2", "メモなし", "2027-01-01");
  const response = await request("/api/export.csv", { headers });
  expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
  const bytes = new Uint8Array(await response.arrayBuffer());
  expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const rows = parseCsv(new TextDecoder().decode(bytes)); // TextDecoderはBOMを除く
  const book = ["b1", "'=1+1", "'@a", "9784003101018", "2027-01-02", "'+p", "", ""];
  expect(rows).toEqual([
    ["book_id", "title", "authors", "isbn13", "recorded_on", "publisher", "format", "kind", "note_id", "note_kind", "note_page", "note_body", "note_created_at"],
    [...book, "n1", "quote", "'-1", body, T],
    [...book, "n2", "memo", "", "'=HYPERLINK(\"x\")", T],
    [...book, "n3", "memo", "", "途中の=は変えない", T],
    ["b2", "メモなし", "", "", "2027-01-01", "", "", "", "", "", "", "", ""],
  ]);
});

it("T-4-5: 数式になりうる記号は、全角や改行でも打ち消す", async () => {
  const risky = ["=1", "+1", "-1", "@A", "＝1", "＋1", "－1", "＠A", "\t=1", "\r=1", "\n=1"];
  for (const [i, title] of risky.entries()) await addBook(`r${i}`, title, "2027-01-01");
  await addBook("ok", "1＋1", "2026-01-01");
  const rows = parseCsv(await (await request("/api/export.csv", { headers })).text()).slice(1);
  expect(Object.fromEntries(rows.map(([id, title]) => [id, title]))).toEqual({
    ...Object.fromEntries(risky.map((title, i) => [`r${i}`, `'${title}`])),
    ok: "1＋1",
  });
});

it("T-4-8: ファイル名は日本時間の日時になる", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-01T15:04:05Z"));
  for (const extension of ["csv", "json"]) {
    const response = await request(`/api/export.${extension}`, { headers });
    expect(response.headers.get("Content-Disposition")).toBe(`attachment; filename="shiori-export-20270102-000405.${extension}"`);
  }
});

it("本が1冊もなくても書き出せる", async () => {
  expect(await (await request("/api/export.json", { headers })).json()).toMatchObject({ book_count: 0, books: [] });
  expect(parseCsv(await (await request("/api/export.csv", { headers })).text())).toHaveLength(1);
});
