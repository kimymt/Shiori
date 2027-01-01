-- Shiori 初期スキーマ（Cloudflare D1 / SQLite）
-- このファイルがテーブル定義の唯一の正。変更は新しい番号のファイルで行い、本ファイルは書き換えない。
-- 日付は 'YYYY-MM-DD'、日時は UTC の 'YYYY-MM-DDTHH:MM:SSZ'（ISO 8601）で保存する。

PRAGMA foreign_keys = ON;

-- 本（書誌と記録）。初期版では1冊につき1件。
CREATE TABLE books (
  id             TEXT PRIMARY KEY,                  -- UUID v4
  title          TEXT NOT NULL CHECK (length(trim(title)) > 0),
  title_normalized TEXT NOT NULL,                   -- 重複判定用（NFKC、空白除去、小文字化）。アプリ側で生成
  authors        TEXT,                              -- 著者名。複数は「 / 」区切りの表示用文字列
  isbn13         TEXT CHECK (isbn13 IS NULL OR (length(isbn13) = 13 AND isbn13 GLOB '97[89][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]')),
  recorded_on    TEXT NOT NULL CHECK (recorded_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  publisher      TEXT,
  format         TEXT,                              -- 判型（例: 四六判、A5）。自由記述
  kind           TEXT,                              -- 種類（例: 単行本、ZINE、写真集）。自由記述
  metadata_source TEXT NOT NULL DEFAULT 'manual'
                 CHECK (metadata_source IN ('manual', 'ndl', 'other')),
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

-- ISBN は一意にしない（別の本として登録する選択を許すため）。重複候補の検索用に索引のみ張る。
CREATE INDEX idx_books_isbn13 ON books (isbn13);
CREATE INDEX idx_books_title_normalized ON books (title_normalized);
CREATE INDEX idx_books_recorded_on ON books (recorded_on DESC);

-- メモと引用。本に直接紐づく。
CREATE TABLE notes (
  id          TEXT PRIMARY KEY,                     -- UUID v4
  book_id     TEXT NOT NULL REFERENCES books (id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('memo', 'quote')),
  body        TEXT NOT NULL CHECK (length(trim(body)) > 0),
  page        TEXT,                                 -- ページ番号。ローマ数字や「p.12-13」も許すため TEXT
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  CHECK (kind <> 'quote' OR (page IS NOT NULL AND length(trim(page)) > 0))
);

CREATE INDEX idx_notes_book_id ON notes (book_id, created_at);

-- ログインセッション。Cookie にはランダムなセッションIDのみを置き、ここではその SHA-256 ハッシュを保存する。
CREATE TABLE sessions (
  id_hash       TEXT PRIMARY KEY,                   -- セッションIDの SHA-256（16進小文字）
  github_user_id INTEGER NOT NULL,                  -- ログイン時に照合した GitHub 数値ID
  csrf_token    TEXT NOT NULL,                      -- このセッション用の CSRF トークン
  created_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL
);

CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);
