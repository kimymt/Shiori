import type { BookInput, MetadataSource } from "./api";
import { isDate } from "./date";
import { toIsbn13 } from "./isbn";

const SOURCES: readonly string[] = ["manual", "ndl", "other"] satisfies MetadataSource[];

export type ParseResult = { ok: true; value: BookInput } | { ok: false; message: string };

/** 画面とAPIで共通の入力検証。前後の空白を除き、任意項目の空文字列はnullにする */
export function parseBook(input: unknown): ParseResult {
  const fail = (message: string): ParseResult => ({ ok: false, message });
  if (typeof input !== "object" || input === null || Array.isArray(input)) return fail("入力の形式が正しくありません。");
  const raw = input as Record<string, unknown>;

  const text: Record<string, string | null> = {};
  for (const key of ["title", "authors", "isbn13", "recorded_on", "publisher", "format", "kind", "metadata_source"]) {
    const value = raw[key] ?? null;
    if (value !== null && typeof value !== "string") return fail("入力の形式が正しくありません。");
    text[key] = value?.trim() || null;
  }

  if (!text.title) return fail("書名を入力してください。");
  const isbn13 = text.isbn13 ? toIsbn13(text.isbn13) : null;
  if (text.isbn13 && !isbn13) return fail("ISBNが正しくありません。数字を確認してください。");
  if (!text.recorded_on || !isDate(text.recorded_on)) return fail("記録日を正しく入力してください。");
  const source = text.metadata_source ?? "manual";
  if (!SOURCES.includes(source)) return fail("書誌の取得元が正しくありません。");

  return {
    ok: true,
    value: {
      title: text.title,
      authors: text.authors!,
      isbn13,
      recorded_on: text.recorded_on,
      publisher: text.publisher!,
      format: text.format!,
      kind: text.kind!,
      metadata_source: source as MetadataSource,
    },
  };
}
