# ナイトジャー 灰域残存

TypeScript と WebGL2 で作った見下ろし型のメカシューティングです。ブラウザ版と Electron 版は同じゲームを使います。

## 開発を始める

Node.js 24 と npm を用意し、リポジトリのルートで実行します。nvm を使う場合は `nvm use` でバージョンを選べます。

```sh
npm ci
npm run dev
```

WebGL2 対応ブラウザで [http://localhost:3000/](http://localhost:3000/) を開きます。Vite がファイルの変更を反映します。型チェックは別途実行してください。

変更を送る前に `npm run check` と `npm test` を実行します。初回は `npx playwright install chromium` でテスト用ブラウザを用意してください。ゲームのロジックだけなら `npm run test:unit` で確認できます。

コミット前の検査は Lefthook が行います。インストールスクリプトを無効にしている環境では `npx lefthook install` で有効にできます。依存関係の更新提案にはリポジトリで Renovate の有効化が必要です。

Web 版は `npm run build` が生成する `dist/` の中身をまとめて配布します。[音源の出典](public/CREDITS.txt) も同梱します。

## PC 版

PC 版に必要な依存関係は `desktop/` のロックファイルで別に管理します。以下はすべてリポジトリのルートで実行します。

```sh
npm ci --prefix desktop
npm run desktop:prepare
npm start --prefix desktop
```

`desktop:prepare` は Web 版をビルドして `desktop/app/web/` にコピーし、外部フォントを同梱のフォントとライセンスに置き換えます。Windows のセーブ先は `%APPDATA%\Nightjar\save\save.json` です。

### Windows と Linux 向けの配布

`unzip` と、[Electron 公式リリース](https://github.com/electron/electron/releases)のうち `desktop/package.json` と同じバージョンの x64 版 ZIP を用意します。Windows 版を `desktop/e-win32-x64.zip`、Linux 版を `desktop/e-linux-x64.zip` に置き、`npm run desktop:build` を実行します。

`desktop/out/` に各 OS の製品版と体験版が生成されます。体験版では4つの任務を遊べます。製品版は体験版のセーブを引き継ぎます。

### Steam 実績の連携（任意）

1. Steamworks に `desktop/steam-achievements.csv` の ID と文を登録します。
2. `npm ci --prefix desktop/app` を実行します。
3. `desktop/app/steam_appid.txt` にゲームの番号だけを書きます。
4. PC 版を組み立て直します。番号がない場合はゲーム内の実績だけが動きます。
