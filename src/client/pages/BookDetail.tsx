import { Link, useParams } from "react-router";
import { getBook } from "../api";
import { ErrorMessage, Page } from "../components/ui";
import { useLoad } from "../useLoad";

/** P-08 本の詳細。メモ・引用はフェーズ4で作る */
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
    <Page title="本の詳細" back="/" action={book && <Link className="button" to={`/books/${id}/edit`}>編集</Link>}>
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
        </>
      )}
    </Page>
  );
}
