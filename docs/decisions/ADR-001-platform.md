# ADR-001: 実行基盤に Cloudflare Pages + Pages Functions + D1 を使う

- 状態: [ADR-005](ADR-005-workers.md) により置き換え
- 日付: 2027-01-01

## 背景

本人1名が使う小規模な Web アプリ。サーバー管理をせず、HTTPS と永続データを低コストで用意したい。

## 決定

- フロントエンドは Cloudflare Pages で静的配信する。
- API は Pages Functions（`functions/` ディレクトリ）で実装する。
- データベースは Cloudflare D1（SQLite）を Pages Functions のバインディング（変数名 `DB`）で使う。
- スキーマは `migrations/` の SQL を `wrangler d1 migrations apply` で適用する。

## 理由

- Pages Functions から D1 をバインディングで直接使える。出典: https://developers.cloudflare.com/pages/functions/bindings/
- 静的配信と API を1プロジェクトで扱え、同一オリジンになるため Cookie と CSRF 対策が単純になる。

## 影響・注意

- Pages Functions で使えるのは Workers の機能の一部。Workers 固有の機能が必要になった場合は、Workers への移行を別 ADR で検討する。
- Node.js 固有 API に依存するライブラリは避け、Web 標準 API（`crypto.subtle`、`fetch`）を使う。
- 利用条件・無料枠・費用は公開前に確認する（PLAN.md の未決事項「公開方法」）。
