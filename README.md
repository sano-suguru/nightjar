# ナイトジャー 灰域残存

TypeScript + WebGL2 の見下ろし型メカシューティング。外部ライブラリは使っていません。

## ブラウザ版の開発

Node.js、npm、Python 3 を使います。リポジトリのルートで次のコマンドを実行します。

    npm ci           # 初回または依存関係の変更時
    npm run check    # 型チェック
    npm run build    # src/ を js/ に変換
    npm run dev      # http://127.0.0.1:3000/ で起動

ビルド済みの `js/` をそのまま使う場合は `npm run dev` だけで起動できます。開発サーバーに自動ビルド機能はありません。TypeScript の変更後は再ビルドしてブラウザを再読み込みしてください。

| ファイル                                   | 役割                                                 |
| ------------------------------------------ | ---------------------------------------------------- |
| src/data.ts                                | 装備の数値、任務、会話、記録、結末                   |
| src/game.ts                                | 機体の挙動、敵の思考、任務の進行                     |
| src/world.ts                               | 戦場の生成、当たり判定、経路探索                     |
| src/shaftmap.ts                            | 大竪坑の地形と建設機                                 |
| src/scar.ts                                | 攻撃が残す傷の地図                                   |
| src/gl.ts                                  | WebGL2 の描画とシェーダー                            |
| src/models.ts                              | 機体と敵の造形                                       |
| src/town.ts / folk.ts                      | 歩ける地下街とドック / 街の人の言葉                  |
| src/film.ts                                | 冒頭の映像                                           |
| src/scenes.ts                              | 途中と結末の映像                                     |
| src/whale.ts                               | 奈落を泳ぐ機械ハクゲイ                               |
| src/roles.ts                               | 敵の役割、連携、盾、蹴り、狙撃                       |
| src/odd.ts                                 | 潜入、寒さ、撤退戦、だれもいない塔の仕組み           |
| src/en.ts / en2.ts / zh.ts / i18n.ts       | 英語の本文 / 中国語の本文 / 表示直前の言葉の切り替え |
| src/hunt.ts                                | 最終任務。ハクゲイの頭、背、腹の中、尾               |
| src/ach.ts                                 | 実績                                                 |
| src/hud.ts / main.ts / input.ts / audio.ts | 計器 / 画面 / 操作 / 音の再生(読めない時は合成音)    |
| snd/                                       | 効果音と曲。出典は CREDITS.txt(すべてCC0)            |

## PC版

desktop/ は Electron の枠です。中身は同じゲームで、通信はしません。保存先は、Windows では %APPDATA%\Nightjar\save\save.json です(Steam Auto-Cloud の対象にできます)。
組み立てるには、このフォルダを `kai`、desktop/ をその隣の `desk` という名前で置きます。desk で npm を使って electron、resedit、@fontsource の4書体を入れ、Electron 公式の win32-x64 と linux-x64 の zip を e-win32-x64.zip と e-linux-x64.zip という名前で置いて、`node build.mjs` を実行します。

`node build.mjs` は製品版と体験版(NightjarDemo)の両方を作ります。体験版は4つの任務だけが遊べ、製品版は体験版の保存を引き継ぎます。

### 実績をSteamにつなぐ

1. Steamworksで、desktop/steam-achievements.csv の id と文を登録します。
2. desktop/app で `npm install steamworks.js` を実行します。
3. desktop/app/steam_appid.txt を作り、ゲームの番号だけを書きます。
4. 組み立て直します。番号が無い間は、ゲーム内の実績だけが動きます。
