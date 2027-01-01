import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import type { BookDetail } from "../../shared/api";
import { parseBook } from "../../shared/book";
import { deleteBook, getBook, updateBook } from "../api";
import { BookForm, toDraft } from "../components/BookForm";
import { ErrorMessage, Page } from "../components/ui";
import { listPath } from "../listPath";
import { useAction } from "../useAction";
import { useLoad } from "../useLoad";

/** P-09 本の編集 */
export function BookEdit() {
  const id = useParams().id!;
  const { data: book, error, reload } = useLoad((signal) => getBook(id, signal), id);
  return (
    <Page title="本を編集" back={`/books/${id}`}>
      <ErrorMessage error={error} retry={reload} />
      {!book && !error && <p role="status">読み込んでいます。</p>}
      {book && <EditForm key={book.id} book={book} />}
    </Page>
  );
}

function EditForm({ book }: { book: BookDetail }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => toDraft(book));
  const { busy, error, run, fail } = useAction();

  function save() {
    const parsed = parseBook(draft);
    if (!parsed.ok) return fail(parsed.message);
    void run(async () => {
      await updateBook(book.id, parsed.value);
      await navigate(`/books/${book.id}`, { replace: true });
    });
  }

  function remove() {
    const notes = book.notes.length ? `メモ・引用${book.notes.length}件も削除されます。` : "";
    if (confirm(`「${book.title}」を削除しますか？${notes}元に戻せません。`)) {
      void run(async () => {
        await deleteBook(book.id);
        await navigate(listPath(), { replace: true });
      });
    }
  }

  return (
    <BookForm draft={draft} setDraft={setDraft} onSubmit={save}>
      <ErrorMessage error={error} />
      <button className="primary" type="submit" disabled={busy}>保存</button>
      <button className="danger" type="button" disabled={busy} onClick={remove}>この本を削除</button>
    </BookForm>
  );
}
