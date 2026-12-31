// 同じ Vite ビルドを PC 版でも使い、外部フォントだけをローカルに置き換える。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = import.meta.dirname;
const dist = path.resolve(dir, "../dist");
const web = path.join(dir, "app/web");
const fonts = path.join(web, "fonts");
const html = fs
  .readFileSync(path.join(dist, "index.html"), "utf8")
  .replace(
    /<link\b[^>]*href="https:\/\/fonts\.googleapis\.com\/[^"]*"[^>]*>/,
    '<link rel="stylesheet" href="./fonts/fonts.css">',
  );
if (!html.includes("./fonts/fonts.css") || /(?:href|src)="https?:/.test(html)) {
  throw new Error("PC版の外部参照を確認してください");
}

fs.rmSync(web, { recursive: true, force: true });
fs.cpSync(dist, web, { recursive: true });
fs.mkdirSync(fonts);
const families = [
  [import.meta.resolve("@fontsource/dela-gothic-one"), [400]],
  [import.meta.resolve("@fontsource/zen-kaku-gothic-new"), [500, 700]],
  [import.meta.resolve("@fontsource/saira-condensed"), [500, 600]],
  [import.meta.resolve("@fontsource/noto-serif-tc"), [900]],
];
let css = "";
for (const [font, weights] of families) {
  const source = path.dirname(fileURLToPath(font));
  const family = path.basename(source);
  fs.copyFileSync(path.join(source, "LICENSE"), path.join(fonts, family + "-LICENSE.txt"));
  for (const weight of weights) {
    css += fs
      .readFileSync(path.join(source, weight + ".css"), "utf8")
      .replace(/url\(\.\/files\/([^)]+)\)/g, (_, file) => {
        fs.copyFileSync(path.join(source, "files", file), path.join(fonts, file));
        return "url(./" + file + ")";
      });
  }
}
fs.writeFileSync(path.join(fonts, "fonts.css"), css);
fs.writeFileSync(path.join(web, "index.html"), html);
