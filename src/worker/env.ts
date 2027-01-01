declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      ASSETS: Fetcher;
      APP_ORIGIN: string;
      GITHUB_CLIENT_ID: string;
      GITHUB_CLIENT_SECRET: string;
      ALLOWED_GITHUB_USER_ID: string;
      SESSION_SECRET: string;
    }
  }
}

export interface Session {
  idHash: string;
  githubUserId: number;
  csrfToken: string;
}

export type AppEnv = { Bindings: Cloudflare.Env; Variables: { session: Session } };

/** 設定の不備を、ログインを許す側に倒さず止める */
export function allowedUserId(env: Cloudflare.Env): number {
  const id = Number(env.ALLOWED_GITHUB_USER_ID);
  if (!/^[1-9]\d*$/.test(env.ALLOWED_GITHUB_USER_ID ?? "") || !Number.isSafeInteger(id)) {
    throw new Error("ALLOWED_GITHUB_USER_ID is not configured");
  }
  return id;
}
