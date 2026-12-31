import { cpSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

const dist = path.resolve(import.meta.dirname, "../dist");
const web = path.join(import.meta.dirname, "app/web");
const html = readFileSync(path.join(dist, "index.html"), "utf8");
if (/(?:href|src)="https?:/.test(html)) throw new Error("PC版の外部参照を確認してください");

rmSync(web, { recursive: true, force: true });
cpSync(dist, web, { recursive: true });
