import type { Lang } from "../i18n/i18n";

let japanese: Intl.Segmenter | undefined;

function words(text: string, lang: Lang) {
  if (lang === "zh") {
    return text.match(/[，。！？；：”’…]?[^，。！？；：“”’…][，。！？；：”’…]*|./g) ?? [];
  }
  if (lang === "en") return text.match(/\S+\s*/g) ?? [];
  if (!Intl.Segmenter) return Array.from(text);

  japanese ??= new Intl.Segmenter("ja", { granularity: "word" });
  const parts: string[] = [];
  for (const { segment } of japanese.segment(text)) {
    const last = parts.length - 1;
    const previous = parts[last];
    if (
      previous !== undefined &&
      !/[。、」!?]$/.test(previous) &&
      /^[\u3041-\u3096ー、。」』!?…]+$/.test(segment) &&
      previous.length + segment.length < 11
    )
      parts[last] = previous + segment;
    else parts.push(segment);
  }
  return parts;
}

interface Layout {
  text: string;
  width: number;
  font: string;
  lang: Lang;
  lines: string[];
}

export class RadioLayout {
  private previous: Layout | undefined;

  constructor(private readonly measure: (s: string) => number) {}

  clear() {
    this.previous = undefined;
  }

  lines(text: string, width: number, font: string, lang: Lang) {
    const old = this.previous;
    if (old && old.text === text && old.width === width && old.font === font && old.lang === lang)
      return old.lines;

    const parts = words(text, lang);
    const widths = new Map<string, number>();
    const wrap = (limit: number) => {
      const lines: string[] = [];
      let line = "";
      for (const part of parts) {
        const next = line + part;
        let size = widths.get(next);
        if (size === undefined) {
          size = this.measure(next);
          widths.set(next, size);
        }
        if (size > limit && !"。、」』!?…ー".includes(part)) {
          lines.push(line);
          line = part.trimStart();
        } else line = next;
      }
      if (line) lines.push(line);
      return lines;
    };
    let lines = wrap(width - 30);
    const count = lines.length;
    if (count > 1) {
      for (let limit = width - 38; limit > width * 0.4; limit -= 8) {
        const balanced = wrap(limit);
        if (balanced.length > count) break;
        lines = balanced;
      }
    }
    this.previous = { text, width, font, lang, lines };
    return lines;
  }
}
