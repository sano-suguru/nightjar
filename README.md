# ナイトジャー 灰域残存

TypeScript と WebGL2 で作った見下ろし型のメカシューティングです。ブラウザ版と Electron 版は同じゲームを使います。

## 開発を始める

Node.js 26 LTS と [pnpm 12](https://pnpm.io/installation) を用意し、リポジトリのルートで実行します。nvm を使う場合は `nvm use` でバージョンを選べます。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

WebGL2 対応ブラウザで [http://localhost:3000/](http://localhost:3000/) を開きます。Vite がファイルの変更を反映します。型チェックは別途実行してください。

変更を送る前に `pnpm check` と `pnpm test` を実行します。初回は `pnpm exec playwright install --only-shell chromium` でテスト用ブラウザを用意してください。ゲームのロジックだけなら `pnpm test:unit` で確認できます。

コミット前の検査は Lefthook が行います。インストールスクリプトを無効にしている環境では `pnpm exec lefthook install` で有効にできます。

Web 版は `pnpm build` が生成する `dist/` の中身をまとめて配布します。[音源の出典](public/CREDITS.txt) も同梱します。

## PC 版

```sh
pnpm desktop:prepare
pnpm --dir desktop start
```

Windows のセーブ先は `%APPDATA%\Nightjar\save\profile.json` です。

### Windows と Linux 向けの配布

`pnpm desktop:build` で Electron を取得し、`desktop/out/release/` に Web・Windows x64・Linux x64 の製品版と体験版の ZIP と `SHA256SUMS` を生成します。Windows 版は未署名です。

体験版は4つの任務を遊べます。製品版は初回起動時に体験版のセーブを引き継ぎます。Windows または Linux で `pnpm test:desktop --packaged` を実行すると、配布用 ZIP を展開し、一時フォルダで引き継ぎを検査します。

GitHub Actions の `Release` を手動実行すると、両 OS で配布物を検証できます。`desktop/app/package.json` のバージョンに `v` を付けたタグをプッシュすると、検証後に GitHub Release の下書きができます。公開は手動です。

### Steam 実績の連携（任意）

1. Steamworks に `desktop/steam-achievements.csv` の ID と文を登録します。
2. `desktop/app/steam_appid.txt` にゲームの番号だけを書きます。
3. PC 版を組み立て直します。番号がない場合はゲーム内の実績だけが動きます。
