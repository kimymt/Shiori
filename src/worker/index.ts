import { Hono } from "hono";
import { auth } from "./auth/routes";
import type { AppEnv } from "./env";
import { errorBody } from "./errors";
import { securityHeaders } from "./middleware/security";
import { api } from "./routes/api";
import { pages } from "./routes/pages";

const app = new Hono<AppEnv>();

app.use(securityHeaders);
app.route("/auth", auth);
app.all("/auth/*", (c) => c.json(errorBody("not_found", "見つかりません。"), 404));
app.route("/api", api);
app.all("/api/*", (c) => c.json(errorBody("not_found", "見つかりません。"), 404));
app.route("/", pages);

app.notFound((c) => c.json(errorBody("not_found", "見つかりません。"), 404));
app.onError((error, c) => {
  console.error(error.name, error.message);
  return c.json(errorBody("internal_error", "サーバーでエラーが起きました。"), 500);
});

export default app;
