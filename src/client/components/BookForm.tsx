import type { Dispatch, FormEvent, ReactNode, SetStateAction } from "react";
import type { Book, BookInput } from "../../shared/api";
import { tokyoDate } from "../../shared/date";

/** 入力途中の値。空欄は空文字列で持つ */
export type Draft = Record<Exclude<keyof BookInput, "metadata_source">, string> & Pick<BookInput, "metadata_source">;

export const emptyDraft = (isbn13 = ""): Draft => ({
  title: "", authors: "", isbn13, recorded_on: tokyoDate(), publisher: "", format: "", kind: "", metadata_source: "manual",
});

export const toDraft = (book: Book): Draft => ({
  title: book.title,
  authors: book.authors ?? "",
  isbn13: book.isbn13 ?? "",
  recorded_on: book.recorded_on,
  publisher: book.publisher ?? "",
  format: book.format ?? "",
  kind: book.kind ?? "",
  metadata_source: book.metadata_source,
});

const FIELDS: { name: Exclude<keyof Draft, "metadata_source">; label: string; hint?: string }[] = [
  { name: "title", label: "書名（必須）" },
  { name: "authors", label: "著者名", hint: "複数の場合は「 / 」で区切ります" },
  { name: "isbn13", label: "ISBN" },
  { name: "recorded_on", label: "記録日（必須）" },
  { name: "publisher", label: "出版者" },
  { name: "format", label: "判型", hint: "例: 四六判、A5" },
  { name: "kind", label: "種類", hint: "例: 単行本、文庫、ZINE" },
];

interface Props {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
  onSubmit: () => void;
  children: ReactNode;
}

export function BookForm({ draft, setDraft, onSubmit, children }: Props) {
  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }
  return (
    <form onSubmit={submit} noValidate>
      {FIELDS.map(({ name, label, hint }) => (
        <div className="field" key={name}>
          <label htmlFor={name}>{label}</label>
          <input
            id={name}
            name={name}
            type={name === "recorded_on" ? "date" : "text"}
            inputMode={name === "isbn13" ? "numeric" : undefined}
            autoComplete="off"
            aria-describedby={hint ? `${name}-hint` : undefined}
            value={draft[name]}
            onChange={(e) => {
              const { value } = e.target;
              setDraft((d) => ({ ...d, [name]: value }));
            }}
          />
          {hint && <small id={`${name}-hint`}>{hint}</small>}
        </div>
      ))}
      {children}
    </form>
  );
}
