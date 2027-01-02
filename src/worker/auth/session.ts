import { allowedUserId, type Session } from "../env";
import { randomToken, sha256Hex } from "../crypto";
import { toDateTime } from "../time";

export const SESSION_COOKIE = "__Host-shiori_session"; // 別のサブドメインから上書きさせない（docs/auth.md）
export const SESSION_SECONDS = 30 * 24 * 60 * 60;

/** 期限切れの行を片付けてからセッションを作り、Cookieに置くIDを返す */
export async function createSession(env: Cloudflare.Env, githubUserId: number): Promise<string> {
  const id = randomToken();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(toDateTime(now)),
    env.DB.prepare(
      "INSERT INTO sessions (id_hash, github_user_id, csrf_token, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    ).bind(await sha256Hex(id), githubUserId, randomToken(), toDateTime(now), toDateTime(now + SESSION_SECONDS * 1000)),
  ]);
  return id;
}

export async function findSession(env: Cloudflare.Env, id: string | undefined): Promise<Session | null> {
  if (!id) return null;
  const idHash = await sha256Hex(id);
  const row = await env.DB.prepare("SELECT github_user_id, csrf_token, expires_at FROM sessions WHERE id_hash = ?")
    .bind(idHash)
    .first<{ github_user_id: number; csrf_token: string; expires_at: string }>();
  if (!row) return null;
  if (row.expires_at <= toDateTime(Date.now())) {
    await deleteSession(env, idHash);
    return null;
  }
  if (row.github_user_id !== allowedUserId(env)) return null;
  return { idHash, githubUserId: row.github_user_id, csrfToken: row.csrf_token };
}

export async function deleteSession(env: Cloudflare.Env, idHash: string): Promise<void> {
  await env.DB.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(idHash).run();
}
