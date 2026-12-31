import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { openSync, type Path } from "fontkit";
import type { Plugin } from "vite";

import { signs } from "../src/world/signs.ts";

const serif = import.meta.resolve("@fontsource/noto-serif-tc");
const sans = import.meta.resolve("@fontsource/zen-kaku-gothic-new");
const fonts = [
  serif,
  sans,
  import.meta.resolve("@fontsource/dela-gothic-one"),
  import.meta.resolve("@fontsource-variable/saira"),
];

function outlines(source: string, characters: Set<string>) {
  const files = new URL("./files/", source);
  const paths = new Map<string, Path>();
  for (const name of readdirSync(files).toSorted()) {
    if (!name.includes("-900-normal") || !name.endsWith(".woff2")) continue;
    const font = openSync(new URL(name, files));
    if (!("glyphForCodePoint" in font)) continue;
    for (const letter of characters) {
      const code = letter.codePointAt(0);
      if (code === undefined || paths.has(letter) || !font.hasGlyphForCodePoint(code)) continue;
      const glyph = font.glyphForCodePoint(code);
      const path = glyph.path
        .transform(1, 0, 0, -1, -glyph.advanceWidth / 2, 0)
        .scale(1000 / font.unitsPerEm);
      paths.set(letter, path);
    }
    if (paths.size === characters.size) break;
  }
  const boxes = Array.from(paths.values(), (path) => path.bbox);
  const top = Math.min(...boxes.map((box) => box.minY));
  const bottom = Math.max(...boxes.map((box) => box.maxY));
  const center = Math.round((top + bottom) / 2);
  const outlinesByLetter = new Map<string, string>();
  for (const [letter, path] of paths) {
    const centered = path.translate(0, -center);
    const { minX, minY, maxX, maxY } = centered.bbox;
    if (Math.max(-minX, -minY, maxX, maxY) > 500)
      throw new Error(`看板の文字枠からはみ出します: ${letter}`);
    outlinesByLetter.set(letter, centered.toSVG());
  }
  return outlinesByLetter;
}

export function signPaths() {
  const entries = Object.entries(signs);
  const characters = new Set(entries.map(([, [label]]) => label).join(""));
  const faces = { serif: outlines(serif, characters), sans: outlines(sans, characters) };
  return Object.fromEntries(
    entries.map(([name, [label, face]]) => {
      const paths = Array.from(label, (letter) => {
        const d = faces[face].get(letter) ?? faces.serif.get(letter) ?? faces.sans.get(letter);
        if (!d) throw new Error(`看板に使える字形がありません: ${letter}`);
        return d;
      });
      return [name, paths];
    }),
  );
}

export function fontLicenses(): Plugin {
  return {
    name: "font-licenses",
    generateBundle() {
      for (const source of fonts) {
        const family = basename(dirname(fileURLToPath(source)));
        this.emitFile({
          type: "asset",
          fileName: `licenses/${family}.txt`,
          source: readFileSync(new URL("./LICENSE", source)),
        });
      }
    },
  };
}
