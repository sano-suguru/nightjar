# Nightjar

- ゲームバランス、既存のセーブ、体験版からの引き継ぎを維持する。仕様を変えるときは影響する挙動をテストで示す。
- マージ前に `npm run check` と `npm test` を通す。既存の警告もコード側で解消する。PC 版に関わる変更は `npm run desktop:prepare` も確認する。
- Codex Cloud では必要に応じて `npm_config_cache=/workspace/scratch/npm-cache` と `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` を使える。
