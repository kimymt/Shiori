# ADR-002: アプリ自身に GitHub OAuth を実装し、数値IDで利用者を制限する

- 状態: 採用
- 日付: 2027-01-01

## 背景

利用者は本人のみ。ログイン方式として、アプリ自身の GitHub OAuth と、Cloudflare Access の GitHub IdP を前段に置く方法があった。

## 決定

アプリ自身に GitHub OAuth（`state` + PKCE S256）を実装し、OAuth 完了後に取得した GitHub 数値IDが環境変数 `ALLOWED_GITHUB_USER_ID` と一致する場合だけ自前セッションを作る。詳細は [../auth.md](../auth.md)。

## 理由

- 認証と利用者制限の挙動をリポジトリ内のコードと仕様書で完結して管理できる。
- GitHub の推奨に従い `state` と PKCE（S256）を使う。出典: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
- ログイン時に本人確認だけ行いトークンを保存しないため、2027-01-05 以降の新規 OAuth App のトークン有効期限（8時間）の影響を受けない（同出典）。

## 検討した代替案

- Cloudflare Access + GitHub IdP（https://developers.cloudflare.com/cloudflare-one/identity/idp-integration/github/）: コードが減るが、設定がリポジトリの外に置かれ、ローカル開発での再現が難しい。不採用。

## 影響

- ログイン名ではなく数値IDで照合する（ログイン名は変更可能なため）。
- 許可IDを変更すると既存セッションは無効になる。
