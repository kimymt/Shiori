import { Link } from "react-router";

/** P-03 本の一覧。本の表示と追加はフェーズ3で作る */
export function BookList() {
  return (
    <>
      <header>
        <h1>Shiori</h1>
        <Link className="button" to="/settings">設定</Link>
      </header>
      <main>
        <p>まだ本がありません。</p>
      </main>
    </>
  );
}
