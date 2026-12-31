import { parseSave, serializeSave, type Save } from "./profile";

interface Pair {
  current: string | null;
  backup: string | null;
}
export interface SaveStorage {
  load(): Pair & { demo?: Pair };
  save(text: string, backup: string): void | Promise<void>;
}

export function webStorage(
  getStorage: () => Pick<Storage, "getItem" | "setItem">,
  demo: boolean,
): SaveStorage {
  const key = demo ? "nightjar-demo" : "nightjar";
  return {
    load() {
      const storage = getStorage();
      const pair = (name: string) => ({
        current: storage.getItem(name),
        backup: storage.getItem(name + ".bak"),
      });
      return demo ? pair(key) : { ...pair(key), demo: pair("nightjar-demo") };
    },
    save(text, backup) {
      const storage = getStorage();
      storage.setItem(key + ".bak", backup);
      storage.setItem(key, text);
    },
  };
}

function restore(storage: SaveStorage, initial: Save) {
  try {
    const { current, backup, demo } = storage.load();
    const imported = "体験版の記録を引き継ぎました。";
    const candidates = [
      [current, ""],
      [backup, "バックアップから復元しました。"],
      [demo?.current, imported],
      [demo?.backup, imported],
    ] as const;
    for (const [text, notice] of candidates) {
      if (text === null || text === undefined) continue;
      const active = parseSave(text);
      if (active) return { active, notice, previous: text };
    }
    const notice =
      current !== null || backup !== null ? "セーブを読み込めません。新しい記録で始めます。" : "";
    return { active: initial, notice, previous: null };
  } catch {
    return { active: initial, notice: "セーブを読み込めません。", previous: null };
  }
}

export function openSave(storage: SaveStorage, initial: Save) {
  const { active, notice, previous } = restore(storage, initial);
  let last = previous;
  let pending = Promise.resolve();
  let needsCopy = notice !== "";
  return {
    active,
    notice,
    async write(save: Save) {
      const text = serializeSave(save);
      const next = pending.then(async () => {
        if (text === last && !needsCopy) return;
        await storage.save(text, last ?? text);
        last = text;
        needsCopy = false;
      });
      pending = next.catch(() => {});
      await next;
    },
  };
}
