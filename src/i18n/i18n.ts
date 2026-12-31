// 言葉の切り替え。画面に出る直前で引くので、ゲームの中身は日本語のまま動く
import { EN, PINYIN, RULES as EN_RULES } from "./en";
import { ZH, HANZI, ZH_RULES } from "./zh";
export type Lang = "ja" | "en" | "zh";
export let lang: Lang = "ja";
const JA = /[ぁ-んァ-ヶ一-龥々]/,
  cache = new Map<string, string>();
export const missing = new Set<string>();
let frag: RegExp | null = null;
const book = () => (lang === "zh" ? { ...ZH, ...HANZI } : { ...EN, ...PINYIN }),
  word = (s: string) => (lang === "zh" ? (ZH[s] ?? HANZI[s]) : (EN[s] ?? PINYIN[s]));
/** 書体。中国語では、端末の簡体字の書体を使う */ export const face = (ja: string) =>
  lang === "zh"
    ? '"PingFang SC","Microsoft YaHei","Noto Sans SC","Noto Sans CJK SC",sans-serif'
    : ja;
/** 原文を今の言葉に直す。丸ごと、型どおり、部分の順に探す */
export function tr(s: string): string {
  if (lang === "ja" || !JA.test(s)) return s;
  const c = cache.get(s);
  if (c !== undefined) return c;
  const b = s.trim();
  let o = word(b);
  if (o === undefined)
    for (const [re, to] of lang === "zh" ? ZH_RULES : EN_RULES) {
      const k = re.exec(b);
      if (k) {
        o = to
          .replace(/\$(\d)/g, (_, i: string) => tr(k[Number(i)] ?? ""))
          .replace(/ short of $/, "")
          .trim();
        break;
      }
    }
  if (o === undefined) {
    frag ??= new RegExp(
      Object.keys(book())
        .filter((k) => k.length > 1 || k === "炉")
        .toSorted((a, other) => other.length - a.length)
        .map((k) => k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"))
        .join("|"),
      "g",
    );
    o = b.replace(frag, (k) => word(k) ?? k);
    if (lang === "zh" ? /[ぁ-んァ-ヶ]/.test(o) : JA.test(o)) missing.add(b);
  }
  if (b !== s) o = s.slice(0, s.length - s.trimStart().length) + o + s.slice(s.trimEnd().length);
  if (cache.size > 4000) cache.clear();
  cache.set(s, o);
  return o;
}
export function setLang(language: Lang) {
  lang = language;
  cache.clear();
  frag = null;
}
