import type { Context } from "hono";
import type { Book, Note } from "../../shared/api";
import type { AppEnv } from "../env";
import { toCsv, toJson, type ExportBook } from "../export/format";

async function loadAll(db: D1Database): Promise<ExportBook[]> {
  // 1つのバッチで読み、本とメモの間に食い違いが出ないようにする
  const [books, notes] = await db.batch<Book | (Note & { book_id: string })>([
    db.prepare(
      `SELECT id, title, authors, isbn13, recorded_on, publisher, format, kind, metadata_source, created_at, updated_at
       FROM books ORDER BY recorded_on DESC, created_at DESC, rowid DESC`,
    ),
    db.prepare("SELECT id, book_id, kind, body, page, created_at, updated_at FROM notes ORDER BY created_at, rowid"),
  ]);
  const byBook = new Map<string, Note[]>();
  for (const { book_id, ...note } of notes!.results as (Note & { book_id: string })[]) {
    const list = byBook.get(book_id);
    if (list) list.push(note);
    else byBook.set(book_id, [note]);
  }
  return (books!.results as Book[]).map((book) => ({ ...book, notes: byBook.get(book.id) ?? [] }));
}

/** Asia/Tokyoの日時を入れたファイル名 */
function fileName(now: number, extension: string): string {
  const [date, time] = new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 19).replace(/[-:]/g, "").split("T");
  return `shiori-export-${date}-${time}.${extension}`;
}

async function respond(c: Context<AppEnv>, extension: string, type: string, format: (books: ExportBook[], now: number) => string) {
  const now = Date.now();
  return c.body(format(await loadAll(c.env.DB), now), 200, {
    "Content-Type": `${type}; charset=utf-8`,
    "Content-Disposition": `attachment; filename="${fileName(now, extension)}"`,
  });
}

export const exportJson = (c: Context<AppEnv>) => respond(c, "json", "application/json", toJson);
export const exportCsv = (c: Context<AppEnv>) => respond(c, "csv", "text/csv", toCsv);
