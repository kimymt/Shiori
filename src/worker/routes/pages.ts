import { type Context, Hono } from "hono";
import { getCookie } from "hono/cookie";
import { findSession, SESSION_COOKIE } from "../auth/session";
import type { AppEnv } from "../env";

/** 未ログインでも返す静的ファイル。HTMLを含めない（docs/auth.md） */
const PUBLIC_FILE = /^\/(?:assets\/[\w.-]+\.(?:js|css)|manifest\.webmanifest|icon-\d+\.png)$/;

function asset(c: Context<AppEnv>, path: string): Promise<Response> {
  return c.env.ASSETS.fetch(new Request(new URL(path, c.req.url), { method: c.req.method, headers: c.req.raw.headers }));
}

export const pages = new Hono<AppEnv>()
  .get("/login", (c) => asset(c, "/login.html"))
  .get("/forbidden", async (c) => {
    const page = await c.env.ASSETS.fetch(new URL("/forbidden.html", c.req.url));
    return new Response(page.body, { status: 403, headers: page.headers });
  })
  .get("*", async (c) => {
    if (PUBLIC_FILE.test(c.req.path)) return asset(c, c.req.path);
    if (!(await findSession(c.env, getCookie(c, SESSION_COOKIE)))) return c.redirect("/login");
    return asset(c, "/index.html"); // 画面の振り分けはフロントエンドが行う
  });
