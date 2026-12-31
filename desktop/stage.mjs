// 同じ Vite ビルドを PC 版でも使い、外部フォントだけをローカルに置き換える。
import fs from "node:fs";
import path from "node:path";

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
const families = {
  "dela-gothic-one": [400],
  "zen-kaku-gothic-new": [500, 700],
  "saira-condensed": [500, 600],
  "noto-serif-tc": [900],
};
let css = "";
for (const [family, weights] of Object.entries(families)) {
  const source = path.join(dir, "node_modules/@fontsource", family);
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
