# データモデル

テーブル定義の唯一の正は [../migrations/](../migrations/) の SQL ファイル。本書は各列の意味と、CSV・JSON の出力形式を定める。

## 共通規則

- データベース: Cloudflare D1（SQLite）。
- 列名は英語の snake_case。
- D1 は `LIKE` と `GLOB` のパターンを50バイトまでしか受け付けない。長いパターンを制約や検索に使わない（`migrations/0002_fix_isbn_check.sql` で、ISBN の制約をこの上限に収まる形へ直した）。
- ID は UUID v4 の文字列。アプリ側で生成する。
- 日付は `YYYY-MM-DD`、日時は UTC の `YYYY-MM-DDTHH:MM:SSZ`（ISO 8601）。
- 記録日の既定値は、登録操作時の Asia/Tokyo の日付。
- 文字列は前後の空白を除いて保存する。空文字列は NULL として保存する（必須列を除く）。

## books

本の書誌と記録。初期版では1冊につき1件で、再読の別記録は作らない。

| 列 | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `id` | TEXT | 必須 | UUID v4 |
| `title` | TEXT | 必須 | 書名 |
| `title_normalized` | TEXT | 必須 | 重複判定用の書名。Unicode NFKC 正規化、全空白除去、小文字化したもの。`title` 更新時に再生成 |
| `authors` | TEXT | 任意 | 著者名。複数いる場合は「 / 」（前後に半角空白）で区切る |
| `isbn13` | TEXT | 任意 | ISBN-13（ハイフンなし13桁、978/979始まり、チェックディジット検証済み）。ISBN のない本は NULL。一意制約は置かない |
| `recorded_on` | TEXT | 必須 | 記録日。本をアプリに登録した日。読了日ではない |
| `publisher` | TEXT | 任意 | 出版者 |
| `format` | TEXT | 任意 | 判型（自由記述） |
| `kind` | TEXT | 任意 | 種類（単行本、文庫、ZINE、写真集など。自由記述） |
| `metadata_source` | TEXT | 必須 | 書誌の取得元。`manual`（手入力）、`ndl`（国立国会図書館）、`other` |
| `created_at` | TEXT | 必須 | 作成日時 |
| `updated_at` | TEXT | 必須 | 更新日時 |

### 重複候補の判定

登録前に次のいずれかに当たる既存の本を候補として返す。

1. `isbn13` が入力 ISBN と一致する。
2. `title_normalized` が入力書名の正規化結果と一致する。

候補があっても登録は妨げない。利用者が「既存の本を開く」か「新しい本として登録する」かを選ぶ。

## notes

本に直接紐づくメモと引用。

| 列 | 型 | 必須 | 意味 |
| --- | --- | --- | --- |
| `id` | TEXT | 必須 | UUID v4 |
| `book_id` | TEXT | 必須 | `books.id`。本の削除時に連動して削除 |
| `kind` | TEXT | 必須 | `memo`（メモ）または `quote`（引用） |
| `body` | TEXT | 必須 | 本文。改行を含められる |
| `page` | TEXT | 引用は必須 | ページ番号。「12」「xii」「12-13」などを許すため文字列。Kindle から入れたものは「位置185」の形にする |
| `created_at` | TEXT | 必須 | 作成日時 |
| `updated_at` | TEXT | 必須 | 更新日時 |

## sessions

ログインセッション。詳細は [auth.md](auth.md)。エクスポートの対象外。

| 列 | 型 | 意味 |
| --- | --- | --- |
| `id_hash` | TEXT | Cookie に置くセッションIDの SHA-256（16進小文字） |
| `github_user_id` | INTEGER | ログイン時に照合した GitHub 数値ID |
| `csrf_token` | TEXT | このセッションの CSRF トークン |
| `created_at` | TEXT | 作成日時 |
| `expires_at` | TEXT | 有効期限 |

## エクスポート形式

エクスポートは全記録（`books` と `notes`）を対象とする。`sessions` は含めない。

### JSON

AI に渡す用途とバックアップ用途を兼ねる。1ファイルに全件を入れ、本ごとにメモ・引用を入れ子にする。

- ファイル名: `shiori-export-YYYYMMDD-HHMMSS.json`（Asia/Tokyo）
- 文字コード: UTF-8（BOMなし）
- `Content-Type: application/json; charset=utf-8`
- 本は `recorded_on` の降順、同日は `created_at` の降順。メモ・引用は `created_at` の昇順。
- 値がない項目は省略せず `null` を出力する。

```json
{
  "format": "shiori-export",
  "version": 1,
  "exported_at": "2027-01-01T05:00:00Z",
  "timezone": "Asia/Tokyo",
  "book_count": 1,
  "books": [
    {
      "id": "0b7c6f7e-2d0e-4f3e-9a51-3c1f1c6a9d10",
      "title": "書名",
      "authors": "著者A / 著者B",
      "isbn13": "9784000000000",
      "recorded_on": "2027-01-01",
      "publisher": "出版者",
      "format": null,
      "kind": null,
      "metadata_source": "ndl",
      "created_at": "2027-01-01T04:00:00Z",
      "updated_at": "2027-01-01T04:00:00Z",
      "notes": [
        {
          "id": "5a2d0c3e-8f4b-4b1a-9c2e-7d6f5e4a3b21",
          "kind": "quote",
          "body": "引用本文",
          "page": "12",
          "created_at": "2027-01-01T04:10:00Z",
          "updated_at": "2027-01-01T04:10:00Z"
        }
      ]
    }
  ]
}
```

`version` は形式を変えたときに上げる。

### CSV

表計算ソフト向け。本とメモ・引用を1行ずつ並べる「メモ・引用単位」の1ファイルとする。

- ファイル名: `shiori-export-YYYYMMDD-HHMMSS.csv`（Asia/Tokyo）
- 文字コード: UTF-8（BOM付き。Excel での文字化けを避けるため）
- 改行: CRLF。区切り: カンマ。値は RFC 4180 に従い、カンマ・改行・二重引用符を含む場合は二重引用符で囲む。
- 1行目は見出し行。
- メモ・引用が1件もない本は、メモ・引用の列を空にした1行を出力する。
- 並び順は JSON と同じ。

| 列 | 内容 |
| --- | --- |
| `book_id` | 本のID |
| `title` | 書名 |
| `authors` | 著者名 |
| `isbn13` | ISBN-13（文字列として出力。先頭に数式扱いを避ける記号は付けない） |
| `recorded_on` | 記録日 |
| `publisher` | 出版者 |
| `format` | 判型 |
| `kind` | 種類 |
| `note_id` | メモ・引用のID |
| `note_kind` | `memo` / `quote` |
| `note_page` | ページ番号 |
| `note_body` | 本文（改行はそのまま、引用符で囲む） |
| `note_created_at` | メモ・引用の作成日時 |

CSV インジェクション対策として、`=`、`+`、`-`、`@`、その全角（`＝`、`＋`、`－`、`＠`）、タブ、CR、LF で始まるセル値の先頭に `'` を付ける。全角を含めるのは、日本語環境の表計算ソフトが数式と解釈することがあるため（出典: https://community.owasp.org/attacks/CSV_Injection ）。ただし `isbn13`、日付、ID の列は対象外（これらの列はその文字で始まらない）。
