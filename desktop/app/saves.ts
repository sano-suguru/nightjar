import fs from "node:fs";
import path from "node:path";

const limit = 1_000_000;

function validate(content: unknown): asserts content is string {
  if (typeof content !== "string" || Buffer.byteLength(content) > limit)
    throw new Error("Invalid save");
  JSON.parse(content);
}

function read(file: string) {
  try {
    if (fs.statSync(file).size > limit) return null;
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

function replace(file: string, text: string) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, text, { flush: true });
  fs.renameSync(tmp, file);
}

const pair = (name: string) => ({ current: read(name), backup: read(name + ".bak") });

export function saveFiles(data: string, demo: boolean) {
  const profile = (name: string) => path.join(data, name, "save", "profile.json");
  const file = profile(demo ? "NightjarDemo" : "Nightjar");
  return {
    load: () => (demo ? pair(file) : { ...pair(file), demo: pair(profile("NightjarDemo")) }),
    save(text: unknown, backup: unknown) {
      validate(text);
      validate(backup);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      replace(file + ".bak", backup);
      replace(file, text);
    },
  };
}
