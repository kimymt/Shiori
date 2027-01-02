# 認証と利用者制限

## 方針

- アプリ自身に GitHub OAuth ログインを実装する（[ADR-002](decisions/ADR-002-auth.md)）。
- GitHub OAuth は本人確認にのみ使う。GitHub API へのアクセスはログイン時の本人確認1回だけで、アクセストークンは保存しない。
- OAuth 完了後に GitHub の数値ID（`id`）を取得し、環境変数 `ALLOWED_GITHUB_USER_ID` と一致する場合だけセッションを作る。ログイン名（`login`）は変更できるため照合に使わない。
- 一致しない GitHub アカウントは、認証に成功してもアプリ利用を拒否する（403 画面を表示し、セッションは作らない）。

## 環境変数・シークレット

| 名前 | 種別 | 内容 |
| --- | --- | --- |
| `GITHUB_CLIENT_ID` | 変数 | OAuth App のクライアントID |
| `GITHUB_CLIENT_SECRET` | シークレット | OAuth App のクライアントシークレット |
| `ALLOWED_GITHUB_USER_ID` | 変数 | 利用を許可する GitHub 数値ID（1件） |
| `APP_ORIGIN` | 変数 | アプリのオリジン（本番は `https://shiori.mymt.casa`、ローカル開発では `http://localhost:8787`）。リダイレクトURLと Origin 検証に使う |
| `SESSION_SECRET` | シークレット | OAuth 一時 Cookie の署名・暗号化鍵（32バイト以上の乱数） |

本番では `APP_ORIGIN` を `wrangler.jsonc` に書き、残りの4つは `wrangler secret put` で入れる。このうち `GITHUB_CLIENT_ID` と `ALLOWED_GITHUB_USER_ID` は秘密ではなく、設定をリポジトリに残さないために同じ方法で入れる。GitHub の数値IDは誰でも調べられるため、隠しても保護にはならない。利用者の制限は、ログイン後の照合だけで成り立たせる。ローカル開発では `.dev.vars` に置く。どちらの値もリポジトリにはコミットしない。

## GitHub OAuth App の設定

- Homepage URL: `APP_ORIGIN`
- Authorization callback URL: `APP_ORIGIN/auth/callback`
- スコープ: 要求しない（公開プロフィールの `id` 取得のみ）
- 本番用とローカル開発用に、別々の OAuth App を登録する。

2027年1月5日以降に新規登録する OAuth App は有効期限8時間のトークンのみを扱う。本アプリはログイン時にしかトークンを使わないため影響しない。出典: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps

## ログイン手順

1. 未ログインで保護対象にアクセスすると `/login` を表示する。
2. 「GitHubでログイン」で `GET /auth/login` を呼ぶ。サーバーは次を行う。
   - `state`（32バイト以上の乱数、base64url）と PKCE の `code_verifier`（43〜128文字）を生成する。
   - `code_challenge = BASE64URL(SHA256(code_verifier))`、`code_challenge_method=S256`。
   - `state` と `code_verifier` を、有効期限10分・HttpOnly・Secure・SameSite=Lax・Path=/auth の Cookie（`shiori_oauth`）に入れる。Cookie の値は AES-GCM で暗号化する（鍵は `SESSION_SECRET` から導出）。
   - `https://github.com/login/oauth/authorize` に `client_id`、`redirect_uri`、`state`、`code_challenge`、`code_challenge_method` を付けてリダイレクトする。
3. GitHub から `GET /auth/callback?code=...&state=...` に戻る。
   - `shiori_oauth` の署名と期限を検証し、`state` が一致しなければ 400。
   - `https://github.com/login/oauth/access_token` に `client_id`、`client_secret`、`code`、`redirect_uri`、`code_verifier` を POST し、アクセストークンを得る（`Accept: application/json`）。
   - `GET https://api.github.com/user` で `id` を取得する（`User-Agent` ヘッダー必須）。
   - アクセストークンは破棄する（保存しない、ログに出さない）。認可コードは URL に含まれるため、Workers Logs では URL の `?` 以降を記録しない（`wrangler.jsonc` の `observability.redact_query_string`）。
   - `id` が `ALLOWED_GITHUB_USER_ID` と一致しなければ 403 画面。
   - 一致すれば、期限切れのセッション行をまとめて削除してから新しいセッションを作成し、`shiori_oauth` を削除して `/` へリダイレクトする。

## セッション

- セッションIDは32バイトの乱数（base64url）。Cookie `__Host-shiori_session` に置く。
  - 属性: HttpOnly、Secure、SameSite=Lax、Path=/、Max-Age=30日。
  - `__Host-` を付けると、ブラウザは Secure・Path=/・Domain なしの Cookie だけを受け入れる。`mymt.casa` の別のサブドメインから上書きされるのを防ぐ。`shiori_oauth` は Path=/auth なので、この接頭辞を使えない。出典: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie
- D1 の `sessions` テーブルには、セッションIDの SHA-256 ハッシュのみを保存する（[data-model.md](data-model.md)）。
- 有効期限は作成から30日。期限切れのセッションは認証時に拒否し、削除する。
- ログアウト（`POST /auth/logout`）でセッション行を削除し、Cookie を消す。
- すべてのページと API でセッションを確認する。対象外は「未ログインで返すもの」に挙げるものだけとする。未認証の API 要求は 401、ページ要求は `/login` へリダイレクト。
- セッション確認時に `github_user_id` が現在の `ALLOWED_GITHUB_USER_ID` と一致することも確認し、一致しなければ拒否する。行は削除しないため、許可IDを元に戻すと以前のセッションも使えるようになる。
- すべてのセッションを無効にするときは、`sessions` の行をすべて削除する（[operations.md](operations.md) の「すべてのログインを無効にする」）。

## CSRF 対策

状態を変える要求（POST、PUT、PATCH、DELETE）では次の両方を確認する。

1. `Origin` ヘッダーが `APP_ORIGIN` と一致する（ない場合は拒否）。
2. リクエストヘッダー `X-CSRF-Token` がセッションの `csrf_token` と一致する。トークンは `GET /api/session` で取得し、フロントエンドのメモリに保持する。

SameSite=Lax の Cookie と合わせて多層で防ぐ。

## 配信時の保護

### 未ログインで返すもの

静的アセットの要求も含め、すべての要求を Worker で先に受ける（`assets.run_worker_first: true`。[ADR-005](decisions/ADR-005-workers.md)）。未ログインで返すのは次のものだけとする。

- `/auth/login`、`/auth/callback`
- `/login` と `/forbidden` の画面
- JavaScript、CSS、manifest、アイコン

アプリ本体の HTML は、`/index.html` を直接指定された場合も含めて未ログインでは返さない。JavaScript は未ログインでも読めるため、秘密情報や読書データを埋め込まない。

### 入口の限定

本番では `workers.dev` とプレビュー URL を無効にし、独自ドメインだけで公開する。

### 応答ヘッダー

すべての応答に次を付ける。ただし `Cache-Control` は、`/api/` と `/auth/` の応答だけに付ける。

| ヘッダー | 内容 |
| --- | --- |
| `Content-Security-Policy` | スクリプトと通信は自サイトのみ。フレーム表示は禁止。WebAssembly は使わないため `'wasm-unsafe-eval'` を許可しない（[ADR-003](decisions/ADR-003-barcode.md)） |
| `Permissions-Policy` | カメラは自サイトのみ |
| `X-Content-Type-Options` | `nosniff`。ブラウザが内容から種類を推測して、HTML などとして扱うのを防ぐ |
| `Referrer-Policy` | `strict-origin`。検索語や認可コードを含む URL を `Referer` ヘッダーに載せず、アクセスの記録に残さない。`no-referrer` は、CSRF 対策で確認する `Origin` が `null` になる場合があるため使わない |
| `Cache-Control` | `no-store`。読書データとログイン途中の応答を、ブラウザや共有のキャッシュに残さない |

Cloudflare の Workers Cache は、`Cache-Control` のない応答も保存し、ログインを確認せずに返す。有効にする場合は、先にこのヘッダーが付いていることを確かめる。出典: https://developers.cloudflare.com/workers/cache/configuration/

### 検証ページの例外

フェーズ2-Aの検証ページに限り、認証なしで一時公開する。条件は次のとおり。

- 本番とは別の Worker に置き、D1 とシークレットに接続しない。
- カメラ映像と読取結果を端末の外へ送らない。
- 検証が終わったら Worker を削除する。

## 受け入れ基準

[test-plan.md](test-plan.md) の「認証」を参照。
