const fs = require("node:fs");
const path = require("node:path");

function read(file) {
  try {
    if (fs.statSync(file).size > 1_000_000) return null;
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function replace(file, text) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, text, { flush: true });
  fs.renameSync(tmp, file);
}

function saveFiles(data, demo) {
  const profile = (name) => path.join(data, name, "save", "profile.json");
  const file = profile(demo ? "NightjarDemo" : "Nightjar");
  const pair = (name) => ({ current: read(name), backup: read(name + ".bak") });
  return {
    load: () => (demo ? pair(file) : { ...pair(file), demo: pair(profile("NightjarDemo")) }),
    save(text, backup) {
      for (const content of [text, backup]) {
        if (typeof content !== "string" || Buffer.byteLength(content) > 1_000_000)
          throw new Error("Invalid save");
        JSON.parse(content);
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      replace(file + ".bak", backup);
      replace(file, text);
    },
  };
}

module.exports = { saveFiles };
