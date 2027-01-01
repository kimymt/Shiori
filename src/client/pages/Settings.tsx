import { useState } from "react";
import { Link } from "react-router";
import type { SessionResponse } from "../../shared/api";
import { ApiError, logout } from "../api";

/** P-11 設定。書き出しはフェーズ5で作る */
export function Settings({ session }: { session: SessionResponse }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onLogout() {
    setBusy(true);
    setError("");
    try {
      await logout();
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) {
        setError(e instanceof Error ? e.message : "ログアウトできませんでした。");
        setBusy(false);
        return;
      }
    }
    location.replace("/login");
  }

  return (
    <>
      <header>
        <h1>設定</h1>
        <Link className="button" to="/">一覧へ戻る</Link>
      </header>
      <main>
        <p>ログイン中のGitHub ID: {session.github_user_id}</p>
        {error && <p role="alert">{error}</p>}
        <button type="button" disabled={busy} onClick={() => void onLogout()}>ログアウト</button>
      </main>
    </>
  );
}
