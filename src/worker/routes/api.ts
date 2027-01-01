import { Hono } from "hono";
import type { SessionResponse } from "../../shared/api";
import type { AppEnv } from "../env";
import { requireCsrf, requireSession } from "../middleware/security";
import { books } from "./books";
import { exportCsv, exportJson } from "./export";
import { lookup } from "./lookup";
import { notes } from "./notes";

export const api = new Hono<AppEnv>()
  .use(requireSession, requireCsrf)
  .get("/session", (c) => {
    const { githubUserId, csrfToken } = c.get("session");
    return c.json<SessionResponse>({ github_user_id: githubUserId, csrf_token: csrfToken });
  })
  .route("/books", books)
  .route("/notes", notes)
  .route("/lookup", lookup)
  .get("/export.json", exportJson)
  .get("/export.csv", exportCsv);
