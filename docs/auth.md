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
| `APP_ORIGIN` | 変数 | アプリのオリジン（例: `https://shiori.pages.dev`）。リダイレクトURLと Origin 検証に使う |
| `SESSION_SECRET` | シークレット | OAuth 一時 Cookie の署名・暗号化鍵（32バイト以上の乱数） |

ローカル開発では `.dev.vars` に置く。リポジトリにはコミットしない。

## GitHub OAuth App の設定

- Homepage URL: `APP_ORIGIN`
- Authorization callback URL: `APP_ORIGIN/auth/callback`
- スコープ: 要求しない（公開プロフィールの `id` 取得のみ）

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
   - アクセストークンは破棄する（保存しない、ログに出さない）。
   - `id` が `ALLOWED_GITHUB_USER_ID` と一致しなければ 403 画面。
   - 一致すればセッションを作成し、`shiori_oauth` を削除して `/` へリダイレクトする。

## セッション

- セッションIDは32バイトの乱数（base64url）。Cookie `shiori_session` に置く。
  - 属性: HttpOnly、Secure、SameSite=Lax、Path=/、Max-Age=30日。
- D1 の `sessions` テーブルには、セッションIDの SHA-256 ハッシュのみを保存する（[data-model.md](data-model.md)）。
- 有効期限は作成から30日。期限切れのセッションは認証時に拒否し、削除する。
- ログアウト（`POST /auth/logout`）でセッション行を削除し、Cookie を消す。
- すべてのページと API（`/auth/*` と静的アセット、manifest、アイコンを除く）でセッションを確認する。未認証の API 要求は 401、ページ要求は `/login` へリダイレクト。
- セッション確認時に `github_user_id` が現在の `ALLOWED_GITHUB_USER_ID` と一致することも確認する（許可IDを変更したら既存セッションが無効になる）。

## CSRF 対策

状態を変える要求（POST、PUT、PATCH、DELETE）では次の両方を確認する。

1. `Origin` ヘッダーが `APP_ORIGIN` と一致する（ない場合は拒否）。
2. リクエストヘッダー `X-CSRF-Token` がセッションの `csrf_token` と一致する。トークンは `GET /api/session` で取得し、フロントエンドのメモリに保持する。

SameSite=Lax の Cookie と合わせて多層で防ぐ。

## 受け入れ基準

[test-plan.md](test-plan.md) の「認証」を参照。
