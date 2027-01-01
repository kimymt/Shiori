-- books.isbn13 の CHECK を、D1 で使える形に直す。
-- 0001 の GLOB は D1 のパターン長の上限を超え、ISBN 付きの本を保存すると
-- "LIKE or GLOB pattern too complex" で失敗する。制約の意味（13桁の数字、978/979始まり）は変えない。
--
-- SQLite は CHECK を変更できないため、表を作り直す。books だけを DROP すると
-- ON DELETE CASCADE で notes が消えるので、notes も新しい表へ写してから入れ替える。

CREATE TABLE books_new (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL CHECK (length(trim(title)) > 0),
  title_normalized TEXT NOT NULL,
  authors        TEXT,
  isbn13         TEXT CHECK (isbn13 IS NULL OR (length(isbn13) = 13 AND substr(isbn13, 1, 3) IN ('978', '979') AND isbn13 NOT GLOB '*[^0-9]*')),
  recorded_on    TEXT NOT NULL CHECK (recorded_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  publisher      TEXT,
  format         TEXT,
  kind           TEXT,
  metadata_source TEXT NOT NULL DEFAULT 'manual'
                 CHECK (metadata_source IN ('manual', 'ndl', 'other')),
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

INSERT INTO books_new (id, title, title_normalized, authors, isbn13, recorded_on, publisher, format, kind, metadata_source, created_at, updated_at)
SELECT id, title, title_normalized, authors, isbn13, recorded_on, publisher, format, kind, metadata_source, created_at, updated_at
FROM books ORDER BY rowid;

CREATE TABLE notes_new (
  id          TEXT PRIMARY KEY,
  book_id     TEXT NOT NULL REFERENCES books_new (id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('memo', 'quote')),
  body        TEXT NOT NULL CHECK (length(trim(body)) > 0),
  page        TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  CHECK (kind <> 'quote' OR (page IS NOT NULL AND length(trim(page)) > 0))
);

INSERT INTO notes_new (id, book_id, kind, body, page, created_at, updated_at)
SELECT id, book_id, kind, body, page, created_at, updated_at
FROM notes ORDER BY rowid;

DROP TABLE notes;
DROP TABLE books;

-- books_new の改名に合わせて、notes_new の外部キーの参照先も books に変わる
ALTER TABLE books_new RENAME TO books;
ALTER TABLE notes_new RENAME TO notes;

CREATE INDEX idx_books_isbn13 ON books (isbn13);
CREATE INDEX idx_books_title_normalized ON books (title_normalized);
CREATE INDEX idx_books_recorded_on ON books (recorded_on DESC);
CREATE INDEX idx_notes_book_id ON notes (book_id, created_at);
