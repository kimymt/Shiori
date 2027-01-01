import { Hono } from "hono";
import type { SessionResponse } from "../../shared/api";
import type { AppEnv } from "../env";
import { requireCsrf, requireSession } from "../middleware/security";

export const api = new Hono<AppEnv>()
  .use(requireSession, requireCsrf)
  .get("/session", (c) => {
    const { githubUserId, csrfToken } = c.get("session");
    return c.json<SessionResponse>({ github_user_id: githubUserId, csrf_token: csrfToken });
  });
