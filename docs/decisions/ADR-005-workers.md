# ADR-005: 実行基盤を Cloudflare Workers + D1、画面を React + TypeScript にする

- 状態: 採用（[ADR-001](ADR-001-platform.md) を置き換える）
- 日付: 2027-01-01

## 背景

ADR-001 では Cloudflare Pages と Pages Functions を採用した。その後の調査で、Cloudflare が新規プロジェクトには Pages ではなく Workers を勧め、新機能の開発も Workers に集中していることがわかった。コードがまだないため、変更は文書の修正だけで済む。

画面の実装技術は、仕様書で決まっていなかった。

## 決定

- 静的アセットと API を、1つの Cloudflare Worker で配信する。
- データベースは引き続き Cloudflare D1 とし、バインディング名を `DB` とする。スキーマは `migrations/` の SQL を `wrangler d1 migrations apply` で適用する。
- API のルーティングには Hono を使う。
- 画面は React + TypeScript で作り、Vite でビルドする。
- `assets.run_worker_first` を `true` にし、静的アセットの要求も含めて Worker を先に実行する。
- 公開には独自ドメイン `shiori.mymt.casa` を使う。本番では `workers.dev` とプレビュー URL を無効にする。

## 理由

- 静的アセットの配信が無料で、関数の課金体系が同じという条件は、Pages と変わらない。出典: https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/
- 新規プロジェクトには Workers が推奨されている。出典: https://developers.cloudflare.com/workers/best-practices/workers-best-practices/
- 同一オリジンで配信できるため、ADR-001 で重視した Cookie と CSRF 対策の単純さを保てる。
- Workers は既定で、一致する静的アセットを Worker より先に返す。そのままでは `index.html` がセッション確認なしで返るため、Worker を先に実行する必要がある。

## 影響・注意

- `run_worker_first` により、静的アセットの要求も Worker の利用回数に数えられる。
- プレビュー URL を使わないので、デプロイ前の確認はローカル環境で行う。
- 独自ドメインの DNS は Cloudflare で管理する必要がある。
- URL を後で変えると、OAuth App の設定変更、再ログイン、ホーム画面への再追加が必要になる。
- Node.js 固有 API に依存するライブラリは避け、Web 標準 API（`crypto.subtle`、`fetch`）を使う。

## 検討した代替案

- Pages を継続する: 引き続き使えるが、新機能の対象から外れ、後で移行作業が生じる可能性がある。
- Svelte: 記述量と配信サイズを抑えやすいが、情報と対応ライブラリが React より少ない。
- フレームワークなし: 依存は最も少ないが、画面遷移、フォーム状態、入力保持を自前で実装する必要がある。
