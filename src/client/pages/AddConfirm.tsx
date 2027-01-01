import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import type { Candidate, DuplicateBook } from "../../shared/api";
import { parseBook } from "../../shared/book";
import { toIsbn13 } from "../../shared/isbn";
import { createBook, findDuplicates, lookupIsbn } from "../api";
import { BookForm, emptyDraft } from "../components/BookForm";
import { ErrorMessage, Page } from "../components/ui";
import { useAction } from "../useAction";
import type { Added } from "./AddScan";

const CONTINUOUS = "shiori.continuous"; // この端末での選択を覚える

/** P-06 確認 */
export function AddConfirm() {
  const [params] = useSearchParams();
  const isbn13 = toIsbn13(params.get("isbn") ?? "");
  if (!isbn13) return <Navigate to="/add/isbn" replace />;
  return <NewBook key={isbn13} isbn13={isbn13} />;
}

/** P-07 手動入力 */
export function AddManual() {
  return <NewBook isbn13={null} />;
}

type Lookup = { state: "idle" | "loading" | "none" | "filled" | "failed" } | { state: "choose"; candidates: Candidate[] };

function NewBook({ isbn13 }: { isbn13: string | null }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => emptyDraft(isbn13 ?? ""));
  const [lookup, setLookup] = useState<Lookup>({ state: isbn13 ? "loading" : "idle" });
  const [attempt, setAttempt] = useState(0);
  const [duplicates, setDuplicates] = useState<DuplicateBook[]>([]);
  const [continuous, setContinuous] = useState(() => localStorage.getItem(CONTINUOUS) === "1");
  const { busy, error, run, fail } = useAction();
  const noticeRef = useRef<HTMLElement>(null);

  /** 裏で届いた書誌は、未入力の欄にだけ入れる */
  const fillEmpty = useCallback((candidate: Candidate) => {
    setDraft((d) => {
      const title = d.title || candidate.title;
      const authors = d.authors || (candidate.authors ?? "");
      const publisher = d.publisher || (candidate.publisher ?? "");
      const changed = title !== d.title || authors !== d.authors || publisher !== d.publisher;
      return { ...d, title, authors, publisher, metadata_source: changed ? "ndl" : d.metadata_source };
    });
  }, []);

  useEffect(() => {
    if (!isbn13) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLookup({ state: "loading" });
    lookupIsbn(isbn13, signal).then(
      (candidates) => {
        if (signal.aborted) return;
        if (candidates.length > 1) return setLookup({ state: "choose", candidates });
        if (candidates[0]) fillEmpty(candidates[0]);
        setLookup({ state: candidates[0] ? "filled" : "none" });
      },
      () => !signal.aborted && setLookup({ state: "failed" }),
    );
    return () => controller.abort();
  }, [isbn13, attempt, fillEmpty]);

  useEffect(() => {
    if (!isbn13) return;
    const controller = new AbortController();
    // ここで失敗しても、登録の直前にもう一度調べる
    findDuplicates(isbn13, "", controller.signal).then((found) => !controller.signal.aborted && setDuplicates(found), () => {});
    return () => controller.abort();
  }, [isbn13]);

  /** acceptedは、利用者が見たうえで別の本として登録すると決めた候補 */
  function register(accepted: DuplicateBook[]) {
    const parsed = parseBook(draft);
    if (!parsed.ok) return fail(parsed.message);
    void run(async () => {
      // 保存後に応答だけが失われた場合の二重登録を防ぐため、毎回調べ直す
      const found = await findDuplicates(parsed.value.isbn13, parsed.value.title);
      if (found.some((book) => !accepted.some((a) => a.id === book.id))) {
        setDuplicates(found);
        requestAnimationFrame(() => noticeRef.current?.focus());
        return;
      }
      const book = await createBook(parsed.value);
      if (isbn13 && continuous) await navigate("/add/scan", { replace: true, state: { title: book.title, isbn13 } satisfies Added });
      else await navigate(`/books/${book.id}`, { replace: true });
    });
  }

  return (
    <Page title={isbn13 ? "内容を確認" : "本を登録"} back="/add/scan">
      {duplicates.length > 0 && (
        <section className="notice" ref={noticeRef} tabIndex={-1} aria-labelledby="duplicates">
          <h2 id="duplicates">同じ本が登録済みかもしれません</h2>
          <ul>
            {duplicates.map((book) => (
              <li key={book.id}>
                <strong>{book.title}</strong>
                <span>{[book.authors, book.recorded_on].filter(Boolean).join(" ・ ")}</span>
                <button type="button" onClick={() => void navigate(`/books/${book.id}`)}>この本を開く</button>
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy} onClick={() => register(duplicates)}>新しい本として登録</button>
        </section>
      )}

      <div role="status">
        {lookup.state === "loading" && <p>書誌を探しています。30秒ほどかかることがあります。待たずに入力して登録できます。</p>}
        {lookup.state === "filled" && <p>書誌が見つかりました。内容を確認してください。</p>}
        {lookup.state === "none" && <p>書誌が見つかりませんでした。書名を入力してください。</p>}
        {lookup.state === "choose" && <p>書誌の候補が{lookup.candidates.length}件あります。</p>}
        {lookup.state === "failed" && <p>書誌を取得できませんでした。入力して登録できます。</p>}
      </div>
      {lookup.state === "failed" && <button type="button" onClick={() => setAttempt((n) => n + 1)}>書誌をもう一度探す</button>}
      {lookup.state === "choose" && (
        <ul className="candidates" aria-label="書誌の候補">
          {lookup.candidates.map((candidate, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  setDraft((d) => ({
                    ...d,
                    title: candidate.title,
                    authors: candidate.authors ?? "",
                    publisher: candidate.publisher ?? "",
                    metadata_source: "ndl",
                  }));
                  setLookup({ state: "filled" });
                }}
              >
                <strong>{candidate.title}</strong>
                <span>{[candidate.authors, candidate.publisher].filter(Boolean).join(" ・ ")}</span>
              </button>
            </li>
          ))}
          <li><button type="button" onClick={() => setLookup({ state: "idle" })}>どれも違う</button></li>
        </ul>
      )}

      <BookForm draft={draft} setDraft={setDraft} onSubmit={() => register([])}>
        {isbn13 && (
          <label className="check">
            <input
              type="checkbox"
              checked={continuous}
              onChange={(e) => {
                setContinuous(e.target.checked);
                localStorage.setItem(CONTINUOUS, e.target.checked ? "1" : "0");
              }}
            />
            登録後、続けて次の本を読み取る
          </label>
        )}
        <ErrorMessage error={error} />
        <button className="primary" type="submit" disabled={busy}>{busy ? "登録しています" : "登録"}</button>
      </BookForm>
    </Page>
  );
}
