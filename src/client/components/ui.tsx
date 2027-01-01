import type { ReactNode } from "react";
import { Link } from "react-router";
import { ApiError } from "../api";

export const errorText = (error: unknown) => (error instanceof Error ? error.message : "エラーが起きました。");

export function Page({ title, back, action, children }: { title: string; back?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header>
        {back && <Link className="back" to={back} aria-label="戻る">‹</Link>}
        <h1>{title}</h1>
        {action}
      </header>
      <main>{children}</main>
    </>
  );
}

export function ErrorMessage({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return (
    <div className="error" role="alert">
      <p>{errorText(error)}</p>
      {error instanceof ApiError && error.status === 401 && <a href="/login">ログインし直す</a>}
      {retry && <button type="button" onClick={retry}>再試行</button>}
    </div>
  );
}
