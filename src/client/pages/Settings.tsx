import { useState } from "react";
import type { SessionResponse } from "../../shared/api";
import { ApiError, logout } from "../api";
import { ExportFiles } from "../components/ExportFiles";
import { ErrorMessage, Page } from "../components/ui";

/** P-11 設定・書き出し */
export function Settings({ session }: { session: SessionResponse }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function onLogout() {
    setBusy(true);
    setError(null);
    try {
      await logout();
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) {
        setError(e);
        setBusy(false);
        return;
      }
    }
    location.replace("/login");
  }

  return (
    <Page title="設定" back="/">
      <ExportFiles />
      <h2>アカウント</h2>
      <p>ログイン中のGitHub ID: {session.github_user_id}</p>
      <ErrorMessage error={error} />
      <button type="button" disabled={busy} onClick={() => void onLogout()}>ログアウト</button>
      <section className="credit">
        <h2>書誌情報について</h2>
        <p>
          書誌情報の取得に、<a href="https://ndlsearch.ndl.go.jp/" target="_blank" rel="noreferrer">国立国会図書館サーチ</a>のAPIを使っています。
          国立国会図書館と、同サーチにデータを提供する機関の書誌情報を、著者名などの表記を整えて表示しています。
        </p>
        <p>
          国立国会図書館の書誌情報のライセンスは、<a href="https://creativecommons.org/licenses/by/4.0/legalcode.ja" target="_blank" rel="noreferrer">クリエイティブ・コモンズ 表示 4.0 国際</a>です。
        </p>
      </section>
    </Page>
  );
}
