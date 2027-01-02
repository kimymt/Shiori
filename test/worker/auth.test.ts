import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCESS_TOKEN, ALLOWED_ID, cookieOf, csrfToken, login, mockGitHub, ORIGIN, request, sessionRows, startLogin } from "./helpers";

afterEach(() => void vi.useRealTimers());

const sha256Base64url = async (text: string) => {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...digest)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};

describe("未ログイン", () => {
  it.each(["/", "/settings", "/books/abc", "/index.html", "/login.html", "/assets/", "/assets/../index.html"])(
    "T-1-1, T-1-14: %s は /login へ移動し、アプリ本体を返さない",
    async (path) => {
      const response = await request(path);
      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toBe("/login");
      expect(await response.text()).not.toContain('id="root"');
    },
  );

  it("T-1-2: APIは401を返す", async () => {
    for (const path of ["/api/session", "/api/books", "/api/export.json"]) {
      const response = await request(path);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: { code: "unauthorized", message: expect.any(String) } });
    }
  });

  it("ログイン画面、利用不可画面、静的ファイルだけを返す", async () => {
    const page = await request("/login");
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("GitHubでログイン");
    expect((await request("/forbidden")).status).toBe(403);
    expect((await request("/manifest.webmanifest")).status).toBe(200);
    const css = html.match(/\/assets\/[\w.-]+\.css/)![0];
    expect((await request(css)).status).toBe(200);
    expect((await request("/assets/missing.js")).status).toBe(404);
  });

  it("すべての応答にCSPなどのヘッダーを付け、外部のスクリプトとWASMを許可しない", async () => {
    for (const path of ["/", "/login", "/forbidden", "/api/session", "/auth/login", "/auth/callback", "/icon-192.png"]) {
      const { headers } = await request(path);
      const csp = headers.get("Content-Security-Policy")!;
      expect(csp, path).toContain("script-src 'self';");
      expect(csp, path).toContain("connect-src 'self'");
      expect(csp, path).toContain("frame-ancestors 'none'");
      expect(csp, path).not.toContain("unsafe");
      expect(headers.get("Permissions-Policy"), path).toBe("camera=(self)");
      expect(headers.get("X-Content-Type-Options"), path).toBe("nosniff");
      expect(headers.get("Referrer-Policy"), path).toBe("strict-origin");
    }
  });
});

it("T-1-15: APIと認証の応答だけを、キャッシュに残さない", async () => {
  const headers = { Cookie: (await login()).cookie! };
  const cacheControl = async (path: string, status: number, init?: RequestInit) => {
    const response = await request(path, init);
    expect(response.status, path).toBe(status);
    return response.headers.get("Cache-Control");
  };
  for (const path of ["/api/session", "/api/books", "/api/export.json", "/api/export.csv"]) {
    expect(await cacheControl(path, 200, { headers }), path).toBe("no-store");
    expect(await cacheControl(path, 401), path).toBe("no-store");
  }
  expect(await cacheControl("/api/books/missing", 404, { headers })).toBe("no-store");
  expect(await cacheControl("/auth/login", 302)).toBe("no-store");
  expect(await cacheControl("/auth/callback", 400)).toBe("no-store");
  for (const path of ["/login", "/manifest.webmanifest", "/icon-192.png"]) expect(await cacheControl(path, 200), path).toContain("must-revalidate");
});

describe("ログイン", () => {
  it("T-1-6: 認可URLにstateとPKCE（S256）を含め、スコープを要求しない", async () => {
    const { response, url } = await startLogin();
    expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(url.searchParams.get("state")).toMatch(/^[\w-]{43}$/);
    expect(url.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/callback`);
    expect(url.searchParams.has("scope")).toBe(false);
    const cookie = response.headers.get("Set-Cookie")!;
    for (const attribute of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/auth", "Max-Age=600"]) expect(cookie).toContain(attribute);
    expect(cookie).not.toContain(url.searchParams.get("state")!);
  });

  it("T-1-3: 許可IDでログインすると一覧を表示でき、Cookieの属性が正しい", async () => {
    const { response, cookie, github, authorizeUrl } = await login();
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/");
    const header = response.headers.getSetCookie().find((c) => c.startsWith("__Host-shiori_session="))!;
    for (const attribute of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/;", "Max-Age=2592000"]) expect(header).toContain(attribute);
    expect(header).not.toContain("Domain"); // __Host- の条件
    expect(response.headers.getSetCookie().some((c) => c.startsWith("shiori_oauth=;") && c.includes("Max-Age=0"))).toBe(true);

    const sent = JSON.parse(String(github.mock.calls[0]![1]!.body));
    expect(await sha256Base64url(sent.code_verifier)).toBe(authorizeUrl.searchParams.get("code_challenge"));

    const page = await request("/books/abc", { headers: { Cookie: cookie! } });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('id="root"');
    const session = await request("/api/session", { headers: { Cookie: cookie! } });
    expect(await session.json()).toEqual({ github_user_id: ALLOWED_ID, csrf_token: expect.stringMatching(/^[\w-]{43}$/) });
  });

  it("T-1-4: 許可ID以外は利用不可画面になり、セッションを作らない", async () => {
    const { response, cookie } = await login(2002);
    expect(response.headers.get("Location")).toBe("/forbidden");
    expect(cookie).toBeUndefined();
    expect(await sessionRows()).toEqual([]);
  });

  it("T-1-5: stateの改ざん、Cookieの欠落や改ざんは400になり、GitHubへ通信しない", async () => {
    const github = mockGitHub(ALLOWED_ID);
    const { url, cookie } = await startLogin();
    const state = url.searchParams.get("state")!;
    const cases: [string, string | undefined][] = [
      [`${state}x`, cookie],
      ["", cookie],
      [state, undefined],
      [state, `${cookie.slice(0, -4)}AAAA`],
      [state, "shiori_oauth=broken"],
      [state, "shiori_oauth=!!.!!"],
    ];
    for (const [s, c] of cases) {
      const response = await request(`/auth/callback?code=x&state=${s}`, c ? { headers: { Cookie: c } } : {});
      expect(response.status).toBe(400);
    }
    expect(github).not.toHaveBeenCalled();
    expect(await sessionRows()).toEqual([]);
  });

  it("10分を過ぎたログインは400になる", async () => {
    mockGitHub(ALLOWED_ID);
    const { url, cookie } = await startLogin();
    vi.useFakeTimers({ now: Date.now() + 10 * 60 * 1000 + 1000, toFake: ["Date"] });
    const response = await request(`/auth/callback?code=x&state=${url.searchParams.get("state")}`, { headers: { Cookie: cookie } });
    expect(response.status).toBe(400);
  });

  it("GitHubがトークンを返さなければ502になり、セッションを作らない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { response } = await login(null);
    expect(response.status).toBe(502);
    expect(await sessionRows()).toEqual([]);
  });

  it("T-1-7: アクセストークンとセッションIDを、D1、Cookie、ログに残さない", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const { response, cookie } = await login();
    const rows = JSON.stringify(await sessionRows());
    expect(rows).not.toContain(ACCESS_TOKEN);
    expect(rows).not.toContain(cookie!.split("=")[1]);
    expect(JSON.stringify([...response.headers])).not.toContain(ACCESS_TOKEN);
    expect(JSON.stringify(logs.flatMap((l) => l.mock.calls))).not.toContain(ACCESS_TOKEN);
  });

  it("許可IDや署名鍵の設定に不備があれば、ログインを始めない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await request("/auth/login", {}, { ALLOWED_GITHUB_USER_ID: "" })).status).toBe(500);
    expect((await request("/auth/login", {}, { SESSION_SECRET: "short" })).status).toBe(500);
  });
});

describe("セッション", () => {
  it("T-1-8, T-1-9: CSRFトークンかOriginが正しくない状態変更は403になる", async () => {
    const cookie = (await login()).cookie!;
    const token = await csrfToken(cookie);
    const cases: Record<string, string>[] = [
      { Origin: ORIGIN },
      { Origin: ORIGIN, "X-CSRF-Token": "wrong" },
      { "X-CSRF-Token": token },
      { Origin: "https://evil.example", "X-CSRF-Token": token },
      { Origin: "null", "X-CSRF-Token": token },
    ];
    for (const headers of cases) {
      for (const [method, path] of [["POST", "/auth/logout"], ["POST", "/api/books"], ["PATCH", "/api/books/x"], ["DELETE", "/api/books/x"]] as const) {
        const response = await request(path, { method, headers: { ...headers, Cookie: cookie } });
        expect(response.status, `${method} ${path} ${JSON.stringify(headers)}`).toBe(403);
      }
    }
    expect(await sessionRows()).toHaveLength(1);
  });

  it("T-1-10: 期限切れのセッションは拒否され、行が削除される", async () => {
    const cookie = (await login()).cookie!;
    await env.DB.prepare("UPDATE sessions SET expires_at = '2020-01-01T00:00:00Z'").run();
    expect((await request("/api/session", { headers: { Cookie: cookie } })).status).toBe(401);
    expect(await sessionRows()).toEqual([]);
  });

  it("ログイン時に、期限切れの行だけをまとめて削除する", async () => {
    await env.DB.batch(
      [["old", "2020-01-01T00:00:00Z"], ["valid", "2999-01-01T00:00:00Z"]].map(([id, expires]) =>
        env.DB.prepare("INSERT INTO sessions VALUES (?, 1001, 't', '2020-01-01T00:00:00Z', ?)").bind(id, expires),
      ),
    );
    await login();
    const ids = (await sessionRows()).map((r) => r.id_hash);
    expect(ids).toHaveLength(2);
    expect(ids).toContain("valid");
  });

  it("T-1-11: ログアウトするとCookieが消え、同じCookieでは401になる", async () => {
    const cookie = (await login()).cookie!;
    const response = await request("/auth/logout", {
      method: "POST",
      headers: { Cookie: cookie, Origin: ORIGIN, "X-CSRF-Token": await csrfToken(cookie) },
    });
    expect(response.status).toBe(204);
    expect(cookieOf(response, "__Host-shiori_session")).toBe("__Host-shiori_session=");
    expect((await request("/api/session", { headers: { Cookie: cookie } })).status).toBe(401);
  });

  it("T-1-12: 許可IDを変更すると既存のセッションが無効になる", async () => {
    const headers = { Cookie: (await login()).cookie! };
    expect((await request("/api/session", { headers })).status).toBe(200);
    const changed = { ALLOWED_GITHUB_USER_ID: "3003" };
    expect((await request("/api/session", { headers }, changed)).status).toBe(401);
    expect((await request("/", { headers }, changed)).headers.get("Location")).toBe("/login");
  });

  it("T-1-16: 運用手順のSQLで、すべてのログインが無効になる", async () => {
    const cookies = [(await login()).cookie!, (await login()).cookie!];
    const statuses = () => Promise.all(cookies.map(async (cookie) => (await request("/api/session", { headers: { Cookie: cookie } })).status));
    expect(await statuses()).toEqual([200, 200]);
    await env.DB.prepare("DELETE FROM sessions").run();
    expect(await statuses()).toEqual([401, 401]);
  });
});
