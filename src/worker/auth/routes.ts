import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { decrypt, encrypt, randomToken, safeEqual, sha256Base64url } from "../crypto";
import { type AppEnv, allowedUserId } from "../env";
import { requireCsrf, requireSession } from "../middleware/security";
import { fetchGitHubUserId } from "./github";
import { createSession, deleteSession, SESSION_COOKIE, SESSION_SECONDS } from "./session";

const OAUTH_COOKIE = "shiori_oauth";
const OAUTH_SECONDS = 10 * 60;
const cookieBase = { httpOnly: true, secure: true, sameSite: "Lax" } as const;

interface OAuthState {
  state: string;
  verifier: string;
  expiresAt: number;
}

const redirectUri = (env: Cloudflare.Env) => `${env.APP_ORIGIN}/auth/callback`;

function loginError(c: Context<AppEnv>, status: 400 | 502, message: string) {
  return c.html(
    `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>ログインできません - Shiori</title></head><body><h1>ログインできません</h1><p>${message}</p><p><a href="/login">ログイン画面へ戻る</a></p></body></html>`,
    status,
  );
}

async function readOAuthState(env: Cloudflare.Env, cookie: string | undefined): Promise<OAuthState | null> {
  const text = cookie ? await decrypt(env.SESSION_SECRET, cookie) : null;
  if (!text) return null;
  const value = JSON.parse(text) as OAuthState;
  return value.expiresAt > Date.now() ? value : null;
}

export const auth = new Hono<AppEnv>()
  .get("/login", async (c) => {
    allowedUserId(c.env); // 設定の不備はGitHubへ移動する前に止める
    const state = randomToken();
    const verifier = randomToken();
    const value: OAuthState = { state, verifier, expiresAt: Date.now() + OAUTH_SECONDS * 1000 };
    setCookie(c, OAUTH_COOKIE, await encrypt(c.env.SESSION_SECRET, JSON.stringify(value)), {
      ...cookieBase,
      path: "/auth",
      maxAge: OAUTH_SECONDS,
    });
    const url = new URL("https://github.com/login/oauth/authorize");
    url.search = new URLSearchParams({
      client_id: c.env.GITHUB_CLIENT_ID,
      redirect_uri: redirectUri(c.env),
      state,
      code_challenge: await sha256Base64url(verifier),
      code_challenge_method: "S256",
    }).toString();
    return c.redirect(url.toString());
  })
  .get("/callback", async (c) => {
    const saved = await readOAuthState(c.env, getCookie(c, OAUTH_COOKIE));
    deleteCookie(c, OAUTH_COOKIE, { ...cookieBase, path: "/auth" }); // 成否によらず1回限りにする
    const state = c.req.query("state");
    const code = c.req.query("code");
    if (!saved || !state || !(await safeEqual(state, saved.state))) {
      return loginError(c, 400, "ログインの有効期限が切れたか、要求が正しくありません。");
    }
    if (!code) return loginError(c, 400, "GitHubでの認証が完了しませんでした。");

    let userId: number;
    try {
      userId = await fetchGitHubUserId(c.env, code, saved.verifier, redirectUri(c.env));
    } catch {
      // 例外の内容は記録しない（トークンやコードがログに残るのを防ぐ）
      console.error("GitHub user lookup failed");
      return loginError(c, 502, "GitHubとの通信に失敗しました。時間をおいてやり直してください。");
    }
    if (userId !== allowedUserId(c.env)) return c.redirect("/forbidden");

    setCookie(c, SESSION_COOKIE, await createSession(c.env, userId), {
      ...cookieBase,
      path: "/",
      maxAge: SESSION_SECONDS,
    });
    return c.redirect("/");
  })
  .post("/logout", requireSession, requireCsrf, async (c) => {
    await deleteSession(c.env, c.get("session").idHash);
    deleteCookie(c, SESSION_COOKIE, { ...cookieBase, path: "/" });
    return c.body(null, 204);
  });
