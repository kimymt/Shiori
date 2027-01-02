import { type FormEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useSearchParams } from "react-router";
import { listBooks } from "../api";
import { AddIcon, BottomBar, CloseIcon, SearchIcon, SettingsIcon } from "../components/BottomBar";
import { ErrorMessage, Page } from "../components/ui";
import { rememberList } from "../listPath";
import { useLoad } from "../useLoad";

/** P-03 本の一覧。検索と絞り込みの条件はURLに持つ */
export function BookList() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const year = params.get("year") ?? "";
  const month = params.get("month") ?? "";
  const filtered = Boolean(q || year);
  const search = params.size ? `?${params}` : "";
  const { data, error, reload } = useLoad((signal) => listBooks(search, signal), search);
  const [text, setText] = useState(q);
  const [searching, setSearching] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);

  useEffect(() => rememberList(search), [search]);

  function update(changes: Record<string, string>) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key);
      return next;
    }, { replace: true });
  }

  // 1文字ごとに問い合わせないよう、入力が止まってから検索する
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => update({ q: text.trim() }), 300);
    return () => clearTimeout(timer);
  }, [text, q]);

  // iOSはタップの処理中にフォーカスしないとキーボードを出さないため、すぐに描画する
  function toggleSearch(open: boolean) {
    flushSync(() => setSearching(open));
    (open ? input : searchButton).current?.focus({ preventScroll: true });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    input.current?.blur(); // キーボードを閉じて結果を見せる
  }

  return (
    <Page title="Shiori">
      <ErrorMessage error={error} retry={reload} />
      {!data && !error && <p role="status">読み込んでいます。</p>}
      {data && filtered && <p role="status">{data.books.length ? `${data.books.length}冊見つかりました。` : "条件に合う本がありません。"}</p>}
      {data && !filtered && data.books.length === 0 && <p>まだ本がありません。</p>}
      <ul className={searching ? "books searching" : "books"}>
        {data?.books.map((book) => (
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
      <BottomBar>
        {searching ? (
          <form role="search" className="glass filters" onSubmit={submit}>
            <select aria-label="記録日の年" value={year} onChange={(e) => update({ year: e.target.value, month: e.target.value ? month : "" })}>
              <option value="">すべての年</option>
              {[...new Set([...(data?.years ?? []), ...(year ? [year] : [])])].map((y) => <option key={y} value={y}>{y}年</option>)}
            </select>
            <select aria-label="記録日の月" value={month} disabled={!year} onChange={(e) => update({ month: e.target.value })}>
              <option value="">すべての月</option>
              {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((m) => <option key={m} value={m}>{m}月</option>)}
            </select>
            <div className="query">
              <input ref={input} type="search" enterKeyHint="search" aria-label="書名・著者名で検索" placeholder="書名・著者名で検索" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
              <button type="button" aria-label="検索を閉じる" onClick={() => toggleSearch(false)}><CloseIcon /></button>
            </div>
          </form>
        ) : (
          <nav className="glass bar" aria-label="メニュー">
            <button ref={searchButton} type="button" className={filtered ? "active" : undefined} aria-label={filtered ? "検索（絞り込み中）" : undefined} onClick={() => toggleSearch(true)}><SearchIcon />検索</button>
            <Link className="button primary" to="/add/scan"><AddIcon />本を追加</Link>
            <Link className="button" to="/settings"><SettingsIcon />設定</Link>
          </nav>
        )}
      </BottomBar>
    </Page>
  );
}
