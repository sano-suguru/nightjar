# ナイトジャー 灰域残存

TypeScript と WebGL2 で作った見下ろし型のメカシューティングです。ブラウザ版と Electron 版は同じゲームを使います。

## 開発を始める

Node.js 24 と npm を用意し、リポジトリのルートで実行します。nvm を使う場合は `nvm use` でバージョンを選べます。

```sh
npm ci
npm run dev
```

WebGL2 対応ブラウザで [http://localhost:3000/](http://localhost:3000/) を開きます。Vite がファイルの変更を反映します。型チェックは別途実行してください。

| コマンド                            | 内容                                                               |
| ----------------------------------- | ------------------------------------------------------------------ |
| `npm run check`                     | 型チェック、型情報を使う Oxlint、Oxfmt の検査を順に実行            |
| `npm run typecheck`                 | ゲーム本体と開発ツール・テストを TypeScript の strict モードで検査 |
| `npm run lint` / `npm run lint:fix` | 警告もエラーとして検出 / 自動修正可能な箇所を修正                  |
| `npm run fmt` / `npm run fmt:check` | Oxfmt で整形 / ファイルを変更せずに検査                            |
| `npm run build`                     | 型チェック後、配布用ファイルを `dist/` に生成                      |
| `npm run preview`                   | ビルド済みの Web 版をローカルで確認                                |
| `npm test`                          | 本番ビルドを生成し、Playwright で Chromium を起動して検証          |

テストを初めて実行する前に `npx playwright install chromium` を実行します。既存の Chromium を使う場合は、環境変数 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` に実行ファイルのパスを指定します。テストはポート 4173 を使います。

Web 版の配布には `dist/` の中身をまとめて使います。相対パスで読み込むので、サブディレクトリにも配置できます。

## ソースの構成

| 場所                        | 内容                                                               |
| --------------------------- | ------------------------------------------------------------------ |
| `index.html`、`src/main.ts` | 起動、画面遷移、ゲームループ                                       |
| `src/game/`                 | 戦闘、敵の行動、任務、地下街                                       |
| `src/world/`                | 地形生成、経路探索、当たり判定、破壊跡                             |
| `src/render/`               | WebGL2、シェーダー、機体とハクゲイの描画                           |
| `src/ui/`                   | HUD、映像、スタイルシート                                          |
| `src/content/`              | 装備、任務データ、台詞、実績                                       |
| `src/i18n/`                 | 言語切り替え、英語・中国語の辞書                                   |
| `src/platform/`             | 入力、音声                                                         |
| `public/`                   | 効果音と楽曲。出典は [CREDITS.txt](public/CREDITS.txt)             |
| `tests/`                    | 戦闘の開始・一時停止・再開、言語設定の保存を確認するブラウザテスト |
| `desktop/`                  | Electron の起動処理、PC 版の組み立て                               |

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
2. `npm install --prefix desktop/app steamworks.js` を実行します。
3. `desktop/app/steam_appid.txt` にゲームの番号だけを書きます。
4. PC 版を組み立て直します。番号がない場合はゲーム内の実績だけが動きます。
