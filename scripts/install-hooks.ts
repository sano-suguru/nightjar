import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

function installHooks() {
  const { CI, LEFTHOOK } = process.env;
  const off = ["0", "false"];
  if (LEFTHOOK ? off.includes(LEFTHOOK) : CI && !off.includes(CI)) return;
  if (!existsSync(".git") || !existsSync("node_modules/lefthook")) return;
  if (spawnSync("git", ["config", "--get", "core.hooksPath"]).status !== 1) return;
  const hook = execFileSync("git", ["rev-parse", "--git-path", "hooks/pre-commit"], {
    encoding: "utf8",
  }).trim();
  if (existsSync(hook)) return;

  const cli = fileURLToPath(import.meta.resolve("lefthook"));
  execFileSync(process.execPath, [cli, "install"], { stdio: "inherit" });
}

installHooks();
