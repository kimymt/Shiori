import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link, useSearchParams } from "react-router";
import { listBooks } from "../api";
import { AddIcon, BottomBar, CloseIcon, SearchIcon, SettingsIcon } from "../components/BottomBar";
import { ErrorMessage, Page } from "../components/ui";
import { rememberList } from "../listPath";
import { useLoad } from "../useLoad";

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1));

/** ボタンを押しても入力欄のフォーカスを外さず、キーボードを出したままにする */
const keepFocus = (e: MouseEvent) => e.preventDefault();

function Chips({ label, all, unit, value, options, onPick }: { label: string; all: string; unit: string; value: string; options: string[]; onPick: (value: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  // 開いたとき、選択中のボタンが隠れていれば見える位置まで送る
  useEffect(() => {
    const active = row.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (active) row.current!.scrollLeft = active.offsetLeft - (row.current!.clientWidth - active.offsetWidth) / 2;
  }, []);
  return (
    <div ref={row} className="chips" role="group" aria-label={label} onMouseDown={keepFocus}>
      {["", ...options].map((option) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onPick(option)}>{option ? option + unit : all}</button>
      ))}
    </div>
  );
}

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
    // 入力の反映を待つ間に年などが変わっても上書きしないよう、描画時の値ではなく現在のURLから作る
    const next = new URLSearchParams(location.search);
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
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

  function clear() {
    setText("");
    update({ q: "", year: "", month: "" });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    input.current?.blur(); // キーボードを閉じて結果を見せる
  }

  return (
    <Page title="Shiori">
      <ErrorMessage error={error} retry={reload} />
      {!data && !error && <p role="status">読み込んでいます。</p>}
      {data && filtered && (
        <div className="result">
          <p role="status">{data.books.length ? `${data.books.length}冊見つかりました。` : "条件に合う本がありません。"}</p>
          <button type="button" aria-label="条件を解除" onClick={clear}>解除</button>
        </div>
      )}
      {data && !filtered && data.books.length === 0 && <p>まだ本がありません。</p>}
      {data && data.books.length > 0 && <div className="columns"><span>記録日</span><span>書名・著者名</span></div>}
      <ul className={searching ? "books searching" : "books"}>
        {data?.books.map((book) => (
          <li key={book.id}>
            <Link to={`/books/${book.id}`}>
              <time className="key" dateTime={book.recorded_on}><small>{book.recorded_on.slice(0, 4)}</small>{book.recorded_on.slice(5)}</time>
              <div className="entry">
                <strong>{book.title}</strong>
                {book.authors && <span>{book.authors}</span>}
                {book.note_count > 0 && <small>メモ・引用 <span className="num">{book.note_count}</span>件</small>}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <BottomBar>
        {searching ? (
          <form role="search" className="panel filters" onSubmit={submit}>
            <Chips label="記録日の年" all="すべての年" unit="年" value={year} options={[...new Set([...(data?.years ?? []), ...(year ? [year] : [])])]} onPick={(value) => update({ year: value, month: value ? month : "" })} />
            {year && <Chips label="記録日の月" all="すべての月" unit="月" value={month} options={MONTHS} onPick={(value) => update({ month: value })} />}
            <div className="query">
              <input ref={input} type="search" enterKeyHint="search" aria-label="書名・著者名で検索" placeholder="書名・著者名で検索" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
              {(filtered || text) && <button type="button" className="clear" onMouseDown={keepFocus} onClick={clear}>解除</button>}
              <button type="button" aria-label="検索を閉じる" onClick={() => toggleSearch(false)}><CloseIcon /></button>
            </div>
          </form>
        ) : (
          <nav className="panel bar" aria-label="メニュー">
            <button ref={searchButton} type="button" className={filtered ? "active" : undefined} aria-label={filtered ? "検索（絞り込み中）" : undefined} onClick={() => toggleSearch(true)}><SearchIcon />検索</button>
            <Link className="button primary" to="/add/scan"><AddIcon />本を追加</Link>
            <Link className="button" to="/settings"><SettingsIcon />設定</Link>
          </nav>
        )}
      </BottomBar>
    </Page>
  );
}
