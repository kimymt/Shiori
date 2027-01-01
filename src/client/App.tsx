import { useCallback, useEffect, useState } from "react";
import { Link, Route, Routes } from "react-router";
import type { SessionResponse } from "../shared/api";
import { ApiError, getSession } from "./api";
import { BookList } from "./pages/BookList";
import { Settings } from "./pages/Settings";

export function App() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setSession(await getSession());
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) location.replace("/login");
      else setError(e instanceof Error ? e.message : "エラーが起きました。");
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (error) {
    return (
      <main className="center">
        <p role="alert">{error}</p>
        <button type="button" onClick={() => void load()}>再試行</button>
      </main>
    );
  }
  if (!session) return <main className="center"><p role="status">読み込んでいます。</p></main>;
  return (
    <Routes>
      <Route path="/" element={<BookList />} />
      <Route path="/settings" element={<Settings session={session} />} />
      <Route path="*" element={<main className="center"><h1>ページが見つかりません</h1><Link className="button" to="/">一覧へ戻る</Link></main>} />
    </Routes>
  );
}
