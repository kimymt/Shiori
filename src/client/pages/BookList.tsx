import { Link } from "react-router";
import { listBooks } from "../api";
import { ErrorMessage, Page } from "../components/ui";
import { useLoad } from "../useLoad";

/** P-03 本の一覧 */
export function BookList() {
  const { data: books, error, reload } = useLoad(listBooks);
  return (
    <Page title="Shiori" action={<Link className="button" to="/settings">設定</Link>}>
      <ErrorMessage error={error} retry={reload} />
      {!books && !error && <p role="status">読み込んでいます。</p>}
      {books?.length === 0 && <p>まだ本がありません。</p>}
      <ul className="books">
        {books?.map((book) => (
          <li key={book.id}>
            <Link to={`/books/${book.id}`}>
              <strong>{book.title}</strong>
              {book.authors && <span>{book.authors}</span>}
              <small>
                {book.recorded_on}
                {book.note_count > 0 && ` ・ メモ・引用 ${book.note_count}件`}
              </small>
            </Link>
          </li>
        ))}
      </ul>
      <Link className="button primary add" to="/add/scan">本を追加</Link>
    </Page>
  );
}
