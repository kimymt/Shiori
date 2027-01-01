import { Hono } from "hono";
import type { Note } from "../../shared/api";
import { parseNote } from "../../shared/book";
import type { AppEnv } from "../env";
import { errorBody } from "../errors";
import { toDateTime } from "../time";

const notFound = errorBody("not_found", "メモ・引用が見つかりません。");

export const notes = new Hono<AppEnv>()
  .patch("/:id", async (c) => {
    const id = c.req.param("id");
    const note = await c.env.DB.prepare("SELECT id, kind, body, page, created_at, updated_at FROM notes WHERE id = ?").bind(id).first<Note>();
    if (!note) return c.json(notFound, 404);
    const body = await c.req.json().catch(() => null);
    if (typeof body !== "object" || body === null || Array.isArray(body)) return c.json(errorBody("invalid_input", "入力の形式が正しくありません。"), 400);
    const parsed = parseNote({ ...note, ...body }); // 送られた項目だけを置き換える
    if (!parsed.ok) return c.json(errorBody("invalid_input", parsed.message), 400);
    const now = toDateTime(Date.now());
    const { value } = parsed;
    await c.env.DB.prepare("UPDATE notes SET kind = ?, body = ?, page = ?, updated_at = ? WHERE id = ?")
      .bind(value.kind, value.body, value.page, now, id).run();
    return c.json<Note>({ id, ...value, created_at: note.created_at, updated_at: now });
  })
  .delete("/:id", async (c) => {
    const deleted = await c.env.DB.prepare("DELETE FROM notes WHERE id = ? RETURNING id").bind(c.req.param("id")).first();
    return deleted ? c.body(null, 204) : c.json(notFound, 404);
  });
