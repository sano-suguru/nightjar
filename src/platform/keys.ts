export const DEFAULT_KEYS = {
  up: "KeyW",
  left: "KeyA",
  down: "KeyS",
  right: "KeyD",
  dash: "Space",
  back: "KeyE",
  melee: "KeyF",
  fix: "KeyR",
};

export type Bindings = typeof DEFAULT_KEYS;
export type Control = keyof Bindings;
export const directions = ["up", "left", "down", "right"] as const;
export const KEYS: [Control, string][] = [
  ["up", "上へ"],
  ["left", "左へ"],
  ["down", "下へ"],
  ["right", "右へ"],
  ["dash", "ブースト"],
  ["melee", "左腕"],
  ["back", "肩"],
  ["fix", "リペア"],
];

export function assignKey(bind: Bindings, action: Control, code: string): Bindings {
  const next = { ...bind };
  const previous = KEYS.find(([name]) => bind[name] === code);
  if (previous) next[previous[0]] = bind[action];
  next[action] = code;
  return next;
}

const names: Record<string, string> = {
  Space: "スペース",
  ShiftLeft: "左Shift",
  ShiftRight: "右Shift",
  ControlLeft: "左Ctrl",
  Tab: "Tab",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};
export const keyName = (code: string) => names[code] ?? code.replace(/^Key|^Digit/, "");

const reserved = new Set(["Escape", "KeyP", "KeyM", "Enter", "F5", "F11", "F12", "Unidentified"]);
export function canBind(code: string) {
  return /^[A-Za-z][a-zA-Z0-9]{0,31}$/.test(code) && !reserved.has(code);
}
