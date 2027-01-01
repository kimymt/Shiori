# Shiori

紙の本の読書記録Webアプリ（個人用）。iPhoneのSafariでホーム画面から起動するPWAとして使う。

## 状態

初期版の機能を https://shiori.mymt.casa で公開している。実装は `docs/` の仕様書に従う。

## 仕様書

| ファイル | 内容 |
| --- | --- |
| [docs/PLAN.md](docs/PLAN.md) | 仕様と開発計画の原本（決定事項と未決事項） |
| [docs/implementation-plan.md](docs/implementation-plan.md) | フェーズごとの作業と完了条件 |
| [docs/requirements.md](docs/requirements.md) | 機能要件（MUST / SHOULD / WON'T） |
| [docs/data-model.md](docs/data-model.md) | データモデルの説明、CSV・JSONの出力形式 |
| [migrations/](migrations/) | テーブル定義（唯一の正） |
| [docs/auth.md](docs/auth.md) | GitHub OAuthログイン、利用者制限、セッション、CSRF対策 |
| [docs/ux.md](docs/ux.md) | 画面一覧と遷移 |
| [docs/decisions/](docs/decisions/) | ADR（技術選定とその理由） |
| [docs/operations.md](docs/operations.md) | デプロイ、切り戻し、バックアップ、復元、費用 |
| [docs/test-plan.md](docs/test-plan.md) | 受け入れ基準 |

## 技術構成

- Cloudflare Workers（静的フロントエンドと API を1つの Worker で配信）
- React + TypeScript（Vite）、API は Hono
- Cloudflare D1（SQLite）
- GitHub OAuth（許可したGitHub数値IDのみ利用可）

## ローカルでの実行

```sh
npm install
cp .dev.vars.example .dev.vars   # 値を入れる。説明は docs/auth.md
npm run db:migrate:local
npm run dev                      # http://localhost:8787
npm run check                    # 型検査、ビルド、テスト
npx playwright install chromium  # 画面テストの準備（初回のみ）
npm run test:e2e                 # 画面テスト
```

Cookie に `Secure` を付けているため、`http://localhost` でのログインには Chrome か Firefox を使う。Safari ではログインが続かないことがある。

`package.json` の `overrides` は、開発ツールが使う `ws` の脆弱性を修正版で解消するための指定。`wrangler` が修正版を使うようになったら削除する。

## 開発の進め方

1. 仕様書を先に更新し、コードは後から合わせる。
2. 実装差分は仕様書と照合して確認する。
3. 仕様と実装が食い違う場合は、実装を変える前に仕様書を直すかどうかを判断する。

AIコーディングエージェント向けの指示は [AGENTS.md](AGENTS.md) にある。
