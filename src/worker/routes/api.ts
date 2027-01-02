import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { SessionResponse } from "../../shared/api";
import type { AppEnv } from "../env";
import { errorBody } from "../errors";
import { requireCsrf, requireSession } from "../middleware/security";
import { books } from "./books";
import { exportCsv, exportJson } from "./export";
import { lookup } from "./lookup";
import { notes } from "./notes";

const limitBody = bodyLimit({
  maxSize: 1_000_000,
  onError: (c) => c.json(errorBody("too_large", "内容が大きすぎて保存できません。1MB以内にしてください。"), 413),
});

export const api = new Hono<AppEnv>()
  .use(requireSession, requireCsrf, limitBody)
  .get("/session", (c) => {
    const { githubUserId, csrfToken } = c.get("session");
    return c.json<SessionResponse>({ github_user_id: githubUserId, csrf_token: csrfToken });
  })
  .route("/books", books)
  .route("/notes", notes)
  .route("/lookup", lookup)
  .get("/export.json", exportJson)
  .get("/export.csv", exportCsv);
