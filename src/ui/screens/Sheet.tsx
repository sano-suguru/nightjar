import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { tr } from "../../i18n/i18n";

interface Props {
  variant?: string;
  children: ComponentChildren;
  footer: ComponentChildren;
}

export function Sheet({ variant = "", children, footer }: Props) {
  const scroll = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useLayoutEffect(() => {
    const box = scroll.current;
    if (!box) return undefined;
    const measure = () => setMore(box.scrollHeight - box.clientHeight - box.scrollTop > 6);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    for (const child of box.children) observer.observe(child);
    box.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      box.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);
  return (
    <div class={`sheet ${variant}`}>
      <div ref={scroll} class={more ? "scroll more" : "scroll"}>
        {children}
      </div>
      <button
        class="nx"
        disabled={!more}
        hidden={!more}
        onClick={() => {
          const box = scroll.current;
          if (box) box.scrollBy({ top: box.clientHeight * 0.7 });
        }}
      >
        {tr("続き ▼")}
      </button>
      {footer}
    </div>
  );
}

const money = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0 });
export const credits = (amount: number) => money.format(amount);
