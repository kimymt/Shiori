import { Link, useParams } from "react-router";
import { getBook } from "../api";
import { ErrorMessage, Page } from "../components/ui";
import { listPath } from "../listPath";
import { useLoad } from "../useLoad";

export const NOTE_KIND = { memo: "メモ", quote: "引用" } as const;

/** Kindleの位置番号には「p.」を付けない */
const pageLabel = (page: string) => (page.startsWith("位置") ? page : `p. ${page}`);

/** P-08 本の詳細 */
export function BookDetail() {
  const id = useParams().id!;
  const { data: book, error, reload } = useLoad((signal) => getBook(id, signal), id);
  const rows = book && [
    ["著者名", book.authors],
    ["記録日", book.recorded_on],
    ["ISBN", book.isbn13],
    ["出版者", book.publisher],
    ["判型", book.format],
    ["種類", book.kind],
  ].filter(([, value]) => value);
  return (
    <Page title="本の詳細" back={listPath()} action={book && <Link className="button" to={`/books/${id}/edit`}>編集</Link>}>
      <ErrorMessage error={error} retry={reload} />
      {!book && !error && <p role="status">読み込んでいます。</p>}
      {book && (
        <>
          <h2 className="title">{book.title}</h2>
          <dl>
            {rows!.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <section className="notes">
            <h2>メモ・引用</h2>
            {book.notes.length === 0 && <p>まだありません。</p>}
            <ul>
              {book.notes.map((note) => (
                <li key={note.id} className={note.kind}>
                  <small>{NOTE_KIND[note.kind]}{note.page && ` ・ ${pageLabel(note.page)}`}</small>
                  <p className="body">{note.body}</p>
                  <Link to={`/books/${id}/notes/${note.id}/edit`} aria-label={`この${NOTE_KIND[note.kind]}を編集`}>編集</Link>
                </li>
              ))}
            </ul>
            <div className="actions">
              <Link className="button" to={`/books/${id}/notes/new?kind=memo`}>メモを追加</Link>
              <Link className="button" to={`/books/${id}/notes/new?kind=quote`}>引用を追加</Link>
            </div>
          </section>
        </>
      )}
    </Page>
  );
}
