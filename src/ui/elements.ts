export function element<T extends HTMLElement>(
  selector: string,
  type: new () => T,
  root: ParentNode = document,
) {
  const found = root.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`${selector} が見つかりません`);
  return found;
}
