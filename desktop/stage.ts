import { cpSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { build } from "rolldown";

const dist = path.resolve(import.meta.dirname, "../dist");
const app = path.join(import.meta.dirname, "app");
const web = path.join(app, "web");
const html = readFileSync(path.join(dist, "index.html"), "utf8");
if (/(?:href|src)="https?:/.test(html)) throw new Error("PC版の外部参照を確認してください");

await build({
  cwd: app,
  input: ["main.ts", "preload.ts"],
  platform: "node",
  external: ["electron", "steamworks.js"],
  output: {
    dir: path.join(app, "dist"),
    format: "cjs",
    entryFileNames: "[name].cjs",
    cleanDir: true,
  },
});
rmSync(web, { recursive: true, force: true });
cpSync(dist, web, { recursive: true });
