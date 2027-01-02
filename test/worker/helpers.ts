import { env } from "cloudflare:workers";
import { vi } from "vitest";
import app from "../../src/worker/index";

export const ORIGIN = "https://shiori.test";
export const ALLOWED_ID = 1001;
export const ACCESS_TOKEN = "gho_test_access_token";

export async function request(path: string, init: RequestInit = {}, overrides: Partial<Cloudflare.Env> = {}) {
  return app.fetch(new Request(ORIGIN + path, { redirect: "manual", ...init }), { ...env, ...overrides });
}

/** Set-Cookieから「名前=値」だけを取り出す */
export function cookieOf(response: Response, name: string): string | undefined {
  return response.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0];
}

export function mockGitHub(userId: number | null) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url === "https://github.com/login/oauth/access_token") {
      return Response.json(userId === null ? { error: "bad_verification_code" } : { access_token: ACCESS_TOKEN });
    }
    if (url === "https://api.github.com/user") return Response.json({ id: userId, login: "someone" });
    throw new Error(`unexpected fetch: ${url}`);
  });
}

export async function startLogin() {
  const response = await request("/auth/login");
  return {
    response,
    url: new URL(response.headers.get("Location")!),
    cookie: cookieOf(response, "shiori_oauth")!,
  };
}

/** GitHubの応答を差し替えて、コールバックまで進める */
export async function login(userId: number | null = ALLOWED_ID) {
  const github = mockGitHub(userId);
  const { url, cookie } = await startLogin();
  const response = await request(`/auth/callback?code=test-code&state=${url.searchParams.get("state")}`, {
    headers: { Cookie: cookie },
  });
  return { response, github, cookie: cookieOf(response, "__Host-shiori_session"), authorizeUrl: url };
}

export async function csrfToken(cookie: string): Promise<string> {
  const response = await request("/api/session", { headers: { Cookie: cookie } });
  return (await response.json<{ csrf_token: string }>()).csrf_token;
}

export async function sessionRows() {
  return (await env.DB.prepare("SELECT * FROM sessions").all()).results;
}
