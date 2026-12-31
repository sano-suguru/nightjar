# Nightjar の開発

Node.js 24 と npm を使います。ルートの `package-lock.json` に合わせて、初回と依存関係の変更後に `npm ci` を実行します。Codex Cloud でホームに書き込めない場合は、先に `export npm_config_cache=/workspace/scratch/npm-cache` を設定してください。

- `npm run dev` で Vite を起動し、WebGL2 対応ブラウザで `http://localhost:3000/` を開きます。
- 変更後は `npm run fmt`、`npm run check` を実行します。既存コードの警告もコード側で修正し、ルールの無効化や検査対象の除外で回避しません。
- `npm test` は本番ビルドを作り、Chromium で検証します。Cloud に Chromium がある場合は `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm test` を使えます。
- ゲームの修正は `src/`、静的ファイルの修正は `public/` で行います。`dist/`、`desktop/app/web/`、`desktop/out/` は生成物です。
- Electron の変更時は `npm ci --prefix desktop` の後で `npm run desktop:prepare` を確認します。配布用 ZIP の要件は README にあります。
