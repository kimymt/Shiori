# AGENTS.md

このリポジトリで作業するAIコーディングエージェント向けの指示。

## 原則

- 仕様書（`docs/` と `migrations/`）が正。実装は仕様書に従う。
- 仕様にない機能を追加しない。必要と判断した場合は、コードより先に仕様書の変更案を出す。
- テーブル定義は `migrations/*.sql` が唯一の正。スキーマ変更は新しい番号のマイグレーションを追加し、既存ファイルは書き換えない。`docs/data-model.md` の説明も同時に更新する。
- 技術選定を変える場合は `docs/decisions/` にADRを追加する。
- 各フェーズの完了時に `docs/test-plan.md` の該当項目を確認する。

## 作業順序

`docs/PLAN.md` の「開発フェーズ」に従う。作業単位と完了条件は `docs/implementation-plan.md` に定める。

1. フェーズ2の最初に、iPhone Safariでのカメラによるバーコード読取とPWAのホーム画面起動を小さな検証ページで確認する（`docs/decisions/ADR-003-barcode.md`）。
2. Workersプロジェクト、D1、GitHubログインを用意し、許可したID以外が利用できないことを確認する（`docs/auth.md`）。
3. 書籍登録、読書記録、エクスポートの順に実装する。

## プッシュ

- プッシュには `git push` ではなく `git pushall` を使う。現在のブランチがGitHubとEntireの両方に送られ、Entireのセッション記録は非公開のEntireだけに送られる。`git push` ではセッション記録が送られない。
- プッシュは、利用者から依頼されたときだけ行う。
- GitHubの `main` はプルリクエスト経由でしか変更できない。作業は別のブランチで行い、`main` で `git pushall` を実行しない（GitHubでは拒否され、Entireの `main` だけが進んで履歴がずれる）。
- プルリクエストは利用者がマージする。マージ後は `main` で `git pull` を実行し、続けて `git push entire main` でEntireの `main` をそろえる。
- `git pushall` はクローンごとの `.git/config` に置いたエイリアスで、内容は `git push origin HEAD && git push entire HEAD`。使えない場合は `git push` で代用せず、利用者に設定を確認する。
- GitHubのリポジトリは公開されている。セッション記録をGitHubへ送らないため、`entire` リモートにGitHubのURLを追加せず、Entireの `checkpoint_push_remote` を `entire` から変更しない。
- セッション記録の送信は、`.entire/settings.json` で既定で止めている（`push_sessions: false`）。送信先の指定がないとEntireは `origin` を選び、公開のGitHubへ送ってしまうため、この値を変更しない。
- 記録を送る端末では、利用者が `.entire/settings.local.json` の `strategy_options` に `"checkpoint_push_remote": "entire"` と `"push_sessions": true` を書く。`entire status` に `Checkpoints sync to: entire` と表示されることを確かめてから、プッシュする。

## 秘密情報

- GitHub OAuthのクライアントシークレット、セッション署名鍵、許可するGitHub数値IDは、Cloudflareの環境変数・シークレットで管理する。リポジトリにコミットしない。
- ローカル開発用の値は `.dev.vars` に置く（`.gitignore` 済み）。

## 未決事項

`docs/PLAN.md` の未チェック項目（MCP連携など）は決まるまで実装しない。
