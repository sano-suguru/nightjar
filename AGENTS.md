# Codex Cloud での開発

ブラウザ版の作業はリポジトリのルートで行います。初回や `package-lock.json` の変更後は `npm ci --cache /workspace/scratch/npm-cache` を実行します。ブラウザ版に `desktop/` の依存関係は不要です。

- `src/` の TypeScript を編集したら `npm run check` で型を確認し、`npm run build` で対応する `js/` を更新します。ブラウザは `js/` を直接読み込みます。
- 動作確認には `npm run dev` を使い、WebGL2 対応ブラウザで `http://127.0.0.1:3000/` を開きます。タイトル画面から「はじめる」を選ぶとオープニングに進みます。
