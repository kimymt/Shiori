import { type Context, Hono } from "hono";
import type { Book, BookDetail, BookInput, BookListItem, BookListResponse, DuplicateBook, DuplicatesResponse, Note } from "../../shared/api";
import { parseBook } from "../../shared/book";
import { toIsbn13 } from "../../shared/isbn";
import { normalizeTitle } from "../../shared/title";
import type { AppEnv } from "../env";
import { errorBody } from "../errors";
import { toDateTime } from "../time";

const COLUMNS = "id, title, authors, isbn13, recorded_on, publisher, format, kind, metadata_source, created_at, updated_at";

const notFound = (c: Context<AppEnv>) => c.json(errorBody("not_found", "本が見つかりません。"), 404);
const invalid = (c: Context<AppEnv>, message: string) => c.json(errorBody("invalid_input", message), 400);

const findBook = (db: D1Database, id: string) =>
  db.prepare(`SELECT ${COLUMNS} FROM books WHERE id = ?`).bind(id).first<Book>();

/** 列の並びは INSERT と UPDATE で共通 */
const values = (b: BookInput) =>
  [b.title, normalizeTitle(b.title), b.authors, b.isbn13, b.recorded_on, b.publisher, b.format, b.kind, b.metadata_source] as const;

export const books = new Hono<AppEnv>()
  .get("/", async (c) => {
    // 作成日時は秒単位なので、同じ秒に登録した本は rowid で新しい順にする
    const { results } = await c.env.DB.prepare(
      `SELECT id, title, authors, recorded_on, (SELECT count(*) FROM notes WHERE book_id = books.id) AS note_count
       FROM books ORDER BY recorded_on DESC, created_at DESC, rowid DESC`,
    ).all<BookListItem>();
    return c.json<BookListResponse>({ books: results });
  })
  .get("/duplicates", async (c) => {
    const isbnInput = c.req.query("isbn")?.trim();
    const isbn13 = isbnInput ? toIsbn13(isbnInput) : null;
    if (isbnInput && !isbn13) return invalid(c, "ISBNが正しくありません。数字を確認してください。");
    const title = normalizeTitle(c.req.query("title") ?? "") || null;
    const { results } = await c.env.DB.prepare(
      `SELECT id, title, authors, recorded_on FROM books WHERE isbn13 = ?1 OR title_normalized = ?2
       ORDER BY recorded_on DESC, created_at DESC, rowid DESC`,
    ).bind(isbn13, title).all<DuplicateBook>();
    return c.json<DuplicatesResponse>({ books: results });
  })
  .post("/", async (c) => {
    const parsed = parseBook(await c.req.json().catch(() => null));
    if (!parsed.ok) return invalid(c, parsed.message);
    const id = crypto.randomUUID();
    const now = toDateTime(Date.now());
    await c.env.DB.prepare(
      `INSERT INTO books (title, title_normalized, authors, isbn13, recorded_on, publisher, format, kind, metadata_source, id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(...values(parsed.value), id, now, now).run();
    return c.json<Book>({ id, ...parsed.value, created_at: now, updated_at: now }, 201);
  })
  .get("/:id", async (c) => {
    const book = await findBook(c.env.DB, c.req.param("id"));
    if (!book) return notFound(c);
    const { results } = await c.env.DB.prepare(
      "SELECT id, kind, body, page, created_at, updated_at FROM notes WHERE book_id = ? ORDER BY created_at, rowid",
    ).bind(book.id).all<Note>();
    return c.json<BookDetail>({ ...book, notes: results });
  })
  .patch("/:id", async (c) => {
    const book = await findBook(c.env.DB, c.req.param("id"));
    if (!book) return notFound(c);
    const body = await c.req.json().catch(() => null);
    if (typeof body !== "object" || body === null || Array.isArray(body)) return invalid(c, "入力の形式が正しくありません。");
    const parsed = parseBook({ ...book, ...body }); // 送られた項目だけを置き換える
    if (!parsed.ok) return invalid(c, parsed.message);
    const now = toDateTime(Date.now());
    await c.env.DB.prepare(
      `UPDATE books SET title = ?, title_normalized = ?, authors = ?, isbn13 = ?, recorded_on = ?, publisher = ?, format = ?, kind = ?,
       metadata_source = ?, updated_at = ? WHERE id = ?`,
    ).bind(...values(parsed.value), now, book.id).run();
    return c.json<Book>({ id: book.id, ...parsed.value, created_at: book.created_at, updated_at: now });
  })
  .delete("/:id", async (c) => {
    // メモと引用は外部キーの ON DELETE CASCADE で消える
    const deleted = await c.env.DB.prepare("DELETE FROM books WHERE id = ? RETURNING id").bind(c.req.param("id")).first();
    return deleted ? c.body(null, 204) : notFound(c);
  });
