import type { ErrorResponse, SessionResponse } from "../shared/api";

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

let csrfToken = ""; // メモリにだけ保持する（docs/auth.md）

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.method && init.method !== "GET") headers.set("X-CSRF-Token", csrfToken);
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError(0, "通信できませんでした。接続を確認してください。");
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ErrorResponse | null;
    throw new ApiError(response.status, body?.error.message ?? "エラーが起きました。");
  }
  return response;
}

export async function getSession(): Promise<SessionResponse> {
  const session = (await (await request("/api/session")).json()) as SessionResponse;
  csrfToken = session.csrf_token;
  return session;
}

export async function logout(): Promise<void> {
  await request("/auth/logout", { method: "POST" });
}
