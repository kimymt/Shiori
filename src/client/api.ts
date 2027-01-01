import type {
  Book,
  BookDetail,
  BookInput,
  BookListResponse,
  Candidate,
  DuplicateBook,
  DuplicatesResponse,
  ErrorResponse,
  LookupResponse,
  Note,
  NoteInput,
  SessionResponse,
} from "../shared/api";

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
  } catch (error) {
    if (init.signal?.aborted) throw error;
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

async function send<T>(method: string, path: string, body: unknown): Promise<T> {
  const response = await request(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return (await response.json()) as T;
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  return (await (await request(path, { signal })).json()) as T;
}

/** searchは ?q=&year=&month= の形 */
export const listBooks = (search: string, signal?: AbortSignal) => get<BookListResponse>(`/api/books${search}`, signal);
export const getBook = (id: string, signal?: AbortSignal) => get<BookDetail>(`/api/books/${encodeURIComponent(id)}`, signal);
export const createBook = (input: BookInput) => send<Book>("POST", "/api/books", input);
export const updateBook = (id: string, input: BookInput) => send<Book>("PATCH", `/api/books/${encodeURIComponent(id)}`, input);

export async function deleteBook(id: string): Promise<void> {
  await request(`/api/books/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export const createNote = (bookId: string, input: NoteInput) => send<Note>("POST", `/api/books/${encodeURIComponent(bookId)}/notes`, input);
export const updateNote = (id: string, input: NoteInput) => send<Note>("PATCH", `/api/notes/${encodeURIComponent(id)}`, input);

export async function deleteNote(id: string): Promise<void> {
  await request(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** ファイル名はサーバーが付けたものを使う */
export async function exportFile(format: "csv" | "json"): Promise<File> {
  const response = await request(`/api/export.${format}`);
  const name = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `shiori-export.${format}`;
  return new File([await response.blob()], name, { type: format === "csv" ? "text/csv" : "application/json" });
}

export async function findDuplicates(isbn13: string | null, title: string, signal?: AbortSignal): Promise<DuplicateBook[]> {
  const query = new URLSearchParams({ isbn: isbn13 ?? "", title });
  return (await get<DuplicatesResponse>(`/api/books/duplicates?${query}`, signal)).books;
}

export async function lookupIsbn(isbn13: string, signal?: AbortSignal): Promise<Candidate[]> {
  return (await get<LookupResponse>(`/api/lookup?isbn=${isbn13}`, signal)).candidates;
}
