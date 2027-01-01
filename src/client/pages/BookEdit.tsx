import { useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import type { BookDetail } from "../../shared/api";
import { parseBook } from "../../shared/book";
import { deleteBook, getBook, updateBook } from "../api";
import { BookForm, toDraft } from "../components/BookForm";
import { ErrorMessage, Page } from "../components/ui";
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
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  async function run(action: () => Promise<unknown>, next: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      await navigate(next, { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function save() {
    const parsed = parseBook(draft);
    if (!parsed.ok) return setError(new Error(parsed.message));
    void run(() => updateBook(book.id, parsed.value), `/books/${book.id}`);
  }

  function remove() {
    const notes = book.notes.length ? `メモ・引用${book.notes.length}件も削除されます。` : "";
    if (confirm(`「${book.title}」を削除しますか？${notes}元に戻せません。`)) void run(() => deleteBook(book.id), "/");
  }

  return (
    <BookForm draft={draft} setDraft={setDraft} onSubmit={save}>
      <ErrorMessage error={error} />
      <button className="primary" type="submit" disabled={busy}>保存</button>
      <button className="danger" type="button" disabled={busy} onClick={remove}>この本を削除</button>
    </BookForm>
  );
}
