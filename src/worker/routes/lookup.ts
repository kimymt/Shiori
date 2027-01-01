import { Hono } from "hono";
import type { LookupResponse } from "../../shared/api";
import { toIsbn13 } from "../../shared/isbn";
import type { AppEnv } from "../env";
import { errorBody } from "../errors";
import { lookupNdl } from "../lookup/ndl";

export const lookup = new Hono<AppEnv>().get("/", async (c) => {
  const isbn13 = toIsbn13(c.req.query("isbn") ?? "");
  if (!isbn13) return c.json(errorBody("invalid_input", "ISBNが正しくありません。数字を確認してください。"), 400);
  try {
    return c.json<LookupResponse>({ candidates: await lookupNdl(isbn13) });
  } catch (error) {
    console.error("NDL lookup failed", error instanceof Error ? error.message : "");
    return c.json(errorBody("lookup_failed", "書誌を取得できませんでした。"), 502);
  }
});
