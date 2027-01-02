import type { Book, Note } from "../../shared/api";
import { toDateTime } from "../time";

// 出力形式は docs/data-model.md の「エクスポート形式」
export type ExportBook = Book & { notes: Note[] };

export function toJson(books: ExportBook[], now: number): string {
  return JSON.stringify({
    format: "shiori-export",
    version: 1,
    exported_at: toDateTime(now),
    timezone: "Asia/Tokyo",
    book_count: books.length,
    books,
  }, null, 2);
}

const HEADER = [
  "book_id", "title", "authors", "isbn13", "recorded_on", "publisher", "format", "kind",
  "note_id", "note_kind", "note_page", "note_body", "note_created_at",
];

/** 表計算ソフトが数式として実行しないよう、先頭に ' を付ける */
const safe = (value: string | null | undefined) => (value && /^[=+\-@＝＋－＠\t\r\n]/.test(value) ? `'${value}` : value);

const quote = (value: string | null | undefined) => {
  const text = value ?? "";
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function toCsv(books: ExportBook[]): string {
  const rows = books.flatMap((book) =>
    (book.notes.length ? book.notes : [undefined]).map((note) => [
      book.id, safe(book.title), safe(book.authors), book.isbn13, book.recorded_on, safe(book.publisher), safe(book.format), safe(book.kind),
      note?.id, note?.kind, safe(note?.page), safe(note?.body), note?.created_at,
    ]),
  );
  return `\uFEFF${[HEADER, ...rows].map((row) => `${row.map(quote).join(",")}\r\n`).join("")}`;
}
