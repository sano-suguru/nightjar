// 言葉の切り替え。画面に出る直前で引くので、ゲームの中身は日本語のまま動く
import { EN, PINYIN, RULES as EN_RULES } from "./en";
import { ZH, HANZI, ZH_RULES } from "./zh";
export type Lang = "ja" | "en" | "zh";
export let lang: Lang = "ja";
const JA = /[ぁ-んァ-ヶ一-龥々]/,
  cache = new Map<string, string>(),
  src = new WeakMap<Node, string>();
export const missing = new Set<string>();
let frag: RegExp | null = null;
/** 今の言葉で出した文。もう一度訳さないための控え */ const made = new Set<string>();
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
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!,
    b = m[2];
  let o = word(b);
  if (o === undefined)
    for (const [re, to] of lang === "zh" ? ZH_RULES : EN_RULES) {
      const k = re.exec(b);
      if (k) {
        o = to
          .replace(/\$(\d)/g, (_, i) => (k[+i] === undefined ? "" : tr(k[+i])))
          .replace(/ short of $/, "")
          .trim();
        break;
      }
    }
  if (o === undefined) {
    frag ??= new RegExp(
      Object.keys(book())
        .filter((k) => k.length > 1 || k === "炉")
        .sort((a, b) => b.length - a.length)
        .map((k) => k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"))
        .join("|"),
      "g",
    );
    o = b.replace(frag, (k) => word(k) ?? k);
    if (lang === "zh" ? /[ぁ-んァ-ヶ]/.test(o) : JA.test(o)) missing.add(b);
  }
  o = m[1] + o + m[3];
  if (cache.size > 4000) cache.clear();
  cache.set(s, o);
  if (lang === "zh") {
    if (made.size > 6000) made.clear();
    made.add(o);
  }
  return o;
}
function node(n: Node) {
  if ((n instanceof Element ? n : n.parentElement)?.getAttribute("translate") === "no") return;
  if (n.nodeType === 3) {
    const v = n.nodeValue || "";
    if (JA.test(v) && !(lang === "zh" && made.has(v))) src.set(n, v);
    const o = src.get(n);
    if (o === undefined) return;
    const t = tr(o);
    if (t !== v) n.nodeValue = t;
  } else {
    if (n instanceof Element) {
      const a = n.getAttribute("aria-label");
      if (a) {
        const h = n as HTMLElement;
        if (JA.test(a) && !made.has(a)) h.dataset.ja = a;
        if (h.dataset.ja) {
          const t = tr(h.dataset.ja);
          if (t !== a) n.setAttribute("aria-label", t);
        }
      }
    }
    n.childNodes.forEach(node);
  }
}
export function setLang(l: Lang) {
  lang = l;
  cache.clear();
  made.clear();
  frag = null;
  document.documentElement.lang = l === "zh" ? "zh-Hans" : l;
  document.title =
    l === "ja"
      ? "ナイトジャー 灰域残存"
      : l === "zh"
        ? "夜鹰 灰域残存"
        : "NIGHTJAR: What the Ash Left";
  node(document.body);
}
export function observeTranslations() {
  new MutationObserver((l) => {
    if (lang === "ja") return;
    for (const m of l) {
      if (m.type === "characterData") node(m.target);
      else m.addedNodes.forEach(node);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
}
