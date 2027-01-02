# 運用手順

コマンドはリポジトリのルートで実行する。`wrangler` へのログインが必要（`npx wrangler login`）。本番の D1 の名前は `shiori`、URL は https://shiori.mymt.casa 。

## デプロイ

1. プルリクエストをマージした後、手元の `main` をそろえる。レビューしていない変更を本番に出さないよう、`git status --short` に `?? .claude/`（手元のツールの設定）以外の行が表示されたら中止する。

   ```sh
   git switch main && git pull --ff-only && git status --short
   ```

2. 依存をロックファイルどおりに入れ直し、検査と画面テストが成功することを確かめる。

   ```sh
   npm ci && npm run check && npm run test:e2e
   ```

3. スキーマを変更する場合は、先に「バックアップ」を行い、マイグレーションを適用する。

   ```sh
   npx wrangler d1 migrations list shiori --remote    # 未適用のファイルを確認
   npx wrangler d1 migrations apply shiori --remote
   ```

4. デプロイする。

   ```sh
   npm run build && npx wrangler deploy
   ```

5. 未ログインの状態で `/` が `/login` へ移ることを確かめる。続けて次のコマンドを実行し、401 と `cache-control: no-store` が返ることを確かめる。

   ```sh
   curl -sS -o /dev/null -D - https://shiori.mymt.casa/api/books
   ```

## 前の版に戻す

```sh
npx wrangler deployments list     # 戻したい版の Version ID を確認
npx wrangler rollback <version-id>
```

戻るのは Worker と画面だけで、データベースは変わらない。スキーマを変更した後に戻す場合は、前の版が新しいスキーマで動くかを先に確かめる。

## バックアップ

次の時期に行う。自動では行われない。

- スキーマを変更する前
- まとまった数の本やメモを登録した後（目安は月1回）

```sh
mkdir -p ~/Documents/Shiori-backups
npx wrangler d1 export shiori --remote --no-schema --table books --table notes \
  --output ~/Documents/Shiori-backups/shiori-$(date +%Y%m%d-%H%M%S).sql
```

- 本とメモ・引用だけを書き出す。ログインセッションは含めない。
- 書き出した後、ファイルに `INSERT INTO "books"` の行があることを確かめる。
- ファイルはリポジトリに置かない。
- アプリの JSON エクスポートは読める形の控えで、この手順では復元に使えない。

## 復元

どちらの方法も、2027-01-01 に検証用のデータベースで試し、本とメモの内容が完全に一致することを確かめた（改行、引用符、SQL に似た文字列を含む）。

### 方法1: Time Travel（直近の誤操作）

無料プランでは7日前まで戻せる。**戻した時点より後の登録・編集は消える。** 実行前に、上の「バックアップ」で現在の状態を残す。

```sh
npx wrangler d1 time-travel info shiori --timestamp 2027-01-01T13:25:00Z   # UTC。データは変わらない
npx wrangler d1 time-travel restore shiori --bookmark=<表示された値>
```

実行後に「元に戻すための bookmark」が表示されるので控えておく。セッションも同じ時点に戻り、ログアウト済みのログインが再び使えるようになる。データを確かめたら、「すべてのログインを無効にする」を行う。

### 方法2: SQL ファイルから新しいデータベースへ（7日より前、またはデータベースを失った場合）

今のデータベースを残したまま、新しいデータベースを作って切り替える。

1. 新しいデータベースを作る。

   ```sh
   npx wrangler d1 create shiori-restored --location apac
   ```

2. `wrangler.jsonc` の `database_name` と `database_id` を、新しいデータベースのものに書き換える。
3. テーブルを作り、データを入れる。

   ```sh
   npx wrangler d1 migrations apply shiori-restored --remote
   npx wrangler d1 execute shiori-restored --remote --file <バックアップのSQLファイル>
   npx wrangler d1 execute shiori-restored --remote \
     --command "SELECT (SELECT count(*) FROM books) AS books, (SELECT count(*) FROM notes) AS notes"
   ```

4. 件数を確かめてから `npm run build && npx wrangler deploy` を実行する。
5. ログインし直し、本とメモが表示されることを確かめる。
6. 問題がなければ、古いデータベースを削除するかどうかを判断する。

バックアップ後に列を増減するマイグレーションを加えた場合は、バックアップ時点のマイグレーションまでを適用してからデータを入れ、その後に残りを適用する。

## すべてのログインを無効にする

次のときに行う。

- 端末を紛失したとき、または不正に使われた疑いがあるとき
- Time Travel でデータベースを戻した後

```sh
npx wrangler d1 execute shiori --remote --command "DELETE FROM sessions"
```

- すべての端末でログインし直しになる。本とメモ・引用は変わらない。
- 実行後、ログインしていた端末で一覧を開き、ログイン画面へ移ることを確かめる。
- 不正に使われた疑いがあるときは、先に GitHub のパスワードと2要素認証を見直す。GitHub にログインできる人は、このアプリにもログインし直せるため。

## シークレットの変更

```sh
npx wrangler secret put <名前>     # 名前は docs/auth.md の一覧を参照
```

- `GITHUB_CLIENT_ID` は公開される値。シークレットの値を誤って入れた場合は、GitHub でシークレットを作り直す。
- `ALLOWED_GITHUB_USER_ID` を変えている間は、以前のログインが使えなくなる。値を元に戻すと再び使えるため、ログインを無効にする目的では使わない。
- `SESSION_SECRET` を変えても、ログイン中のセッションは有効なまま残る。この鍵はログイン途中の Cookie にだけ使う。

## アクセスの記録

Worker への要求とエラーを、Workers Logs に7日間残す。Cloudflare の管理画面（Workers & Pages → Observability）で見る。

| 残るもの | 残らないもの |
| --- | --- |
| 日時、パス、メソッド、状態コード、接続元のIPアドレスなどの要求ヘッダー、Worker が出したエラー | URL の `?` 以降（検索語、ログイン時の認可コード）、要求と応答の本文。Cookie と、名前に `auth` や `token` を含むヘッダーの値は伏せ字になる |

- 不正に使われた疑いがあるときは、`/forbidden` への移動、連続する 401、見覚えのない接続元がないかを調べる。
- 出典: https://developers.cloudflare.com/workers/observability/logs/workers-logs/

## GitHub の設定

リポジトリの外にある設定なので、次の状態を保つ。変更は利用者が判断する。

| 場所 | 状態 |
| --- | --- |
| Settings → Rules → Rulesets | `main` への変更はプルリクエストと `check` の成功を必須にし、強制プッシュと削除を禁止する。所有者も迂回できない |
| Settings → Advanced Security | シークレットスキャン、push protection、Dependabot の通知と修正を有効にする |

- `check` は `.github/workflows/check.yml` の名前で、`npm ci` と `npm run check` を実行する。画面テストは含まないため、デプロイの前に手元で実行する。
- シークレットスキャンは、形式の決まったトークンを検出する。`SESSION_SECRET` のような独自の乱数は検出できないことがある。
- GitHub Actions は、公開リポジトリでは無料で使える。リポジトリを非公開にすると、無料枠の時間を消費する。出典: https://docs.github.com/en/billing/concepts/product-billing/github-actions

## 費用と上限

2027-01-01 に公式資料で確認した。出典: [Workers の料金](https://developers.cloudflare.com/workers/platform/pricing/)、[Workers の上限](https://developers.cloudflare.com/workers/platform/limits/)、[D1 の上限](https://developers.cloudflare.com/d1/platform/limits/)。Workers Logs は 2027-01-02 に確認した。出典: [Observability の料金](https://developers.cloudflare.com/observability/pricing/)

| 項目 | 無料プラン | 超えた場合 |
| --- | --- | --- |
| Worker の要求 | 1日10万回（アカウント全体） | 日本時間の午前9時までエラーになる |
| 1回の CPU 時間 | 10ミリ秒 | 続けて超えるとエラーになる |
| D1 の読取 | 1日500万行 | 日本時間の午前9時までエラーになる |
| D1 の書込 | 1日10万行 | 同上 |
| D1 の容量 | 1データベース500MB | 書き込めなくなる |
| Workers Logs | 1日0.5GB（アカウント全体） | 日本時間の午前9時まで記録が止まる。アプリは動く |

有料プラン（月5ドルから）では、上限の代わりに超過分の料金がかかる。

### レート制限は設定しない

2027-01-01 に利用者が判断した。

- 未ログインの要求も Worker が受けるため、大量のアクセスがあると利用回数を消費する。読書記録が漏れることはない。
- `mymt.casa` では、Cloudflare の Bot Fight Mode、DDoS 対策、AI 学習用ボットの遮断が有効になっている。
- 残るリスク: これらをすり抜ける連続アクセスや、アプリの不具合による繰り返しは止まらない。無料プランでは一時的に使えなくなり、有料プランでは追加料金がかかる可能性がある。
- 見直す目安: Cloudflare の管理画面（Workers & Pages → shiori → Metrics）で、要求が1日1万回を超える日が続いたとき。

### データが増えたときの目安

1,000冊とメモ・引用5,000件（1件約200字）をローカル環境に入れて測った。

| 操作 | 応答時間 | 応答の大きさ |
| --- | --- | --- |
| 一覧 | 約7ミリ秒 | 217KB |
| 検索・絞り込み | 約4ミリ秒 | 2〜18KB |
| 書き出し | 約45ミリ秒 | 4.2〜4.7MB |

- 一覧は、この規模ではページ分割が要らない。
- 書き出しは、ファイルを組み立てる CPU 時間だけで約7〜9ミリ秒かかり、無料プランの上限の10ミリ秒に近い。この規模に近づいて書き出しに失敗するようになったら、組み立てをブラウザ側に移すか、分割する。データベースのバックアップはこの影響を受けない。
