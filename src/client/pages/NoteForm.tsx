import { type FormEvent, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import type { Note, NoteInput } from "../../shared/api";
import { parseNote } from "../../shared/book";
import { ApiError, createNote, deleteNote, getBook, updateNote } from "../api";
import { ErrorMessage, Page } from "../components/ui";
import { useAction } from "../useAction";
import { useLoad } from "../useLoad";
import { NOTE_KIND } from "./BookDetail";

/** P-10 メモ・引用の追加 */
export function NoteNew() {
  const bookId = useParams().id!;
  const kind = useSearchParams()[0].get("kind") === "quote" ? "quote" : "memo";
  return (
    <Page title={`${NOTE_KIND[kind]}を追加`} back={`/books/${bookId}`}>
      <NoteForm bookId={bookId} initial={{ kind, body: "", page: null }} />
    </Page>
  );
}

/** P-10 メモ・引用の編集 */
export function NoteEdit() {
  const { id, noteId } = useParams();
  const bookId = id!;
  const { data: book, error, reload } = useLoad((signal) => getBook(bookId, signal), bookId);
  const note = book?.notes.find((n) => n.id === noteId);
  return (
    <Page title="メモ・引用を編集" back={`/books/${bookId}`}>
      <ErrorMessage error={error} retry={reload} />
      {!book && !error && <p role="status">読み込んでいます。</p>}
      {book && !note && <p>メモ・引用が見つかりません。</p>}
      {note && <NoteForm key={note.id} bookId={bookId} initial={note} note={note} />}
    </Page>
  );
}

function NoteForm({ bookId, initial, note }: { bookId: string; initial: NoteInput; note?: Note }) {
  const navigate = useNavigate();
  const [kind, setKind] = useState(initial.kind);
  const [body, setBody] = useState(initial.body);
  const [page, setPage] = useState(initial.page ?? "");
  const { busy, error, run, fail } = useAction();
  const uncertain = useRef(false); // 直前の追加が、保存されたかどうか不明
  const done = () => navigate(`/books/${bookId}`, { replace: true });

  /** 応答が失われた後の再試行で、同じ内容を二重に追加しない */
  async function add(value: NoteInput) {
    if (uncertain.current) {
      const { notes } = await getBook(bookId);
      if (notes.some((n) => n.kind === value.kind && n.body === value.body && n.page === value.page)) return;
    }
    try {
      await createNote(bookId, value);
    } catch (e) {
      uncertain.current = e instanceof ApiError && e.status === 0;
      throw e;
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseNote({ kind, body, page });
    if (!parsed.ok) return fail(parsed.message);
    void run(async () => {
      await (note ? updateNote(note.id, parsed.value) : add(parsed.value));
      await done();
    });
  }

  function remove() {
    if (!note || !confirm(`この${NOTE_KIND[note.kind]}を削除しますか？元に戻せません。`)) return;
    void run(async () => {
      await deleteNote(note.id);
      await done();
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <fieldset>
        <legend>種別</legend>
        {(["memo", "quote"] as const).map((k) => (
          <label key={k}>
            <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /> {NOTE_KIND[k]}
          </label>
        ))}
      </fieldset>
      <div className="field">
        <label htmlFor="body">本文（必須）</label>
        <textarea id="body" rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="page">ページ番号{kind === "quote" && "（必須）"}</label>
        <input id="page" autoComplete="off" aria-describedby="page-hint" value={page} onChange={(e) => setPage(e.target.value)} />
        <small id="page-hint">例: 12、12-13、xii</small>
      </div>
      <ErrorMessage error={error} />
      <button className="primary" type="submit" disabled={busy}>保存</button>
      {note && <button className="danger" type="button" disabled={busy} onClick={remove}>削除</button>}
    </form>
  );
}
