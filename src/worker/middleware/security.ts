import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { findSession, SESSION_COOKIE } from "../auth/session";
import { safeEqual } from "../crypto";
import type { AppEnv } from "../env";
import { errorBody } from "../errors";

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const securityHeaders = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  c.res = new Response(c.res.body, c.res); // ASSETSの応答はヘッダーを変更できないため作り直す
  c.res.headers.set("Content-Security-Policy", CSP);
  c.res.headers.set("Permissions-Policy", "camera=(self)");
  c.res.headers.set("X-Content-Type-Options", "nosniff");
  c.res.headers.set("Referrer-Policy", "strict-origin");
  if (/^\/(?:api|auth)\//.test(c.req.path)) c.res.headers.set("Cache-Control", "no-store");
});

export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const session = await findSession(c.env, getCookie(c, SESSION_COOKIE));
  if (!session) return c.json(errorBody("unauthorized", "ログインが必要です。"), 401);
  c.set("session", session);
  await next();
});

/** 状態を変える要求で、送信元とCSRFトークンの両方を確認する。requireSessionの後に使う */
export const requireCsrf = createMiddleware<AppEnv>(async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD") return next();
  const token = c.req.header("X-CSRF-Token");
  if (
    c.req.header("Origin") !== c.env.APP_ORIGIN ||
    !token ||
    !(await safeEqual(token, c.get("session").csrfToken))
  ) {
    return c.json(errorBody("forbidden", "要求を確認できませんでした。画面を開き直してください。"), 403);
  }
  await next();
});
