export interface SessionResponse {
  github_user_id: number;
  csrf_token: string;
}

export interface ErrorResponse {
  error: { code: string; message: string };
}

export type MetadataSource = "manual" | "ndl" | "other";

/** 登録・更新で送る項目 */
export interface BookInput {
  title: string;
  authors: string | null;
  isbn13: string | null;
  recorded_on: string;
  publisher: string | null;
  format: string | null;
  kind: string | null;
  metadata_source: MetadataSource;
}

export interface Book extends BookInput {
  id: string;
  created_at: string;
  updated_at: string;
}

export interface NoteInput {
  kind: "memo" | "quote";
  body: string;
  page: string | null;
}

export interface Note extends NoteInput {
  id: string;
  created_at: string;
  updated_at: string;
}

export type BookListItem = Pick<Book, "id" | "title" | "authors" | "recorded_on"> & { note_count: number };
export type DuplicateBook = Pick<Book, "id" | "title" | "authors" | "recorded_on">;
export type BookDetail = Book & { notes: Note[] };
export type Candidate = Pick<Book, "title" | "authors" | "publisher">;

/** yearsは、絞り込みによらず本が登録されている年（新しい順） */
export interface BookListResponse { books: BookListItem[]; years: string[] }
export interface DuplicatesResponse { books: DuplicateBook[] }
export interface LookupResponse { candidates: Candidate[] }
