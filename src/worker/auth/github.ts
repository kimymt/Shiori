const TIMEOUT_MS = 10_000;

/** 認可コードから本人の数値IDを得る。アクセストークンはこの関数の外に出さない */
export async function fetchGitHubUserId(
  env: Cloudflare.Env,
  code: string,
  codeVerifier: string,
  redirectUri: string,
): Promise<number> {
  const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "Shiori" },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // GitHubはコードが無効でも200でerrorを返す
  const token = tokenResponse.ok ? (await tokenResponse.json<{ access_token?: unknown }>()).access_token : undefined;
  if (typeof token !== "string" || !token) throw new Error("GitHub did not return an access token");

  const userResponse = await fetch("https://api.github.com/user", {
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "User-Agent": "Shiori" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const id = userResponse.ok ? (await userResponse.json<{ id?: unknown }>()).id : undefined;
  if (typeof id !== "number" || !Number.isSafeInteger(id)) throw new Error("GitHub did not return a user id");
  return id;
}
