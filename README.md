# Kumarism GitHub Editor

GitHub Pages上で動く、Cloudflare不要の記事編集UIです。GitHub APIで記事を直接編集し、GitHub Actionsによるサイト更新につなげます。

## 初回設定（管理者が行うこと）

1. GitHubの Settings → Developer settings → OAuth Apps → New OAuth App でOAuth Appを作成。
2. Homepage URLとAuthorization callback URLに `https://kumarismweb.github.io/kumarism/editor/` を設定。
3. OAuth Appの設定で **Enable Device Flow** を有効化し、Client IDを控える。
4. このリポジトリの Settings → Pages → Build and deployment → Source を **GitHub Actions** に設定。
5. ActionsのDeployが成功したら https://kumarismweb.github.io/kumarism/editor/ を開く。
6. Client ID、記事リポジトリ、記事フォルダを入力してGitHubログインする。

既定の記事リポジトリは `kumarismweb/kumarism-claud`、記事フォルダは `src/content/posts` です。実際の記事配置に合わせて画面内設定から変更できます。

## セキュリティ

- OAuth Device Flowを利用し、Client Secretをブラウザに置きません。
- Client IDは公開情報です。PAT、Client Secret、Private Keyは入力・コミットしないでください。
- OAuthトークンはブラウザのsessionStorageに保持し、ログアウト時に消去します。
- `public_repo` 権限は公開リポジトリへの書き込みを許可します。GitHubの承認画面を必ず確認してください。

## 開発

`npm install` → `npm run dev` / `npm run build`

MIT License
