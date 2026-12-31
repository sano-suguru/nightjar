# Nightjar

- ゲームバランス、現行形式での体験版からの引き継ぎを維持する。仕様を変えるときは影響する挙動をテストで示す。
- マージ前に `pnpm check` と `pnpm test` を通す。既存の警告もコード側で解消する。PC 版に関わる変更は `pnpm desktop:prepare` も確認する。
- Codex Cloud の初期化には `bash scripts/setup-cloud.sh` を使う。
