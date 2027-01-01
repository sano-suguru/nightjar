import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import { extract } from "@electron-internal/extract-zip";
import { _electron, expect, type Page } from "@playwright/test";

import game from "./app/package.json" with { type: "json" };

const desktop = import.meta.dirname;
const timeout = 30000;
const packaged = process.argv.includes("--packaged");

async function unpack(root: string, name: string) {
  const [os, file] =
    process.platform === "win32" ? ["Windows", "Nightjar.exe"] : ["Linux", "nightjar"];
  const zip = path.join(desktop, "out/release", `${name}-${game.version}-${os}-x64.zip`);
  const dir = path.join(root, "packages");
  await extract(zip, { dir });
  return path.join(dir, `${name}-${os}`, file);
}

function expectLanguage(page: Page, lang: "ja" | "en") {
  return expect
    .poll(
      async () => {
        const data = await page.evaluate(() => window.desk?.load().current);
        return data ? JSON.parse(data) : null;
      },
      { timeout },
    )
    .toMatchObject({ set: { lang } });
}

function expectFile(file: string, lang: "ja" | "en") {
  assert.partialDeepStrictEqual(JSON.parse(readFileSync(file, "utf8")), { set: { lang } });
}

async function run(
  root: string,
  demo: boolean,
  check: (page: Page, file: string) => Promise<void>,
) {
  const name = demo ? "NightjarDemo" : "Nightjar";
  const profile = path.join(root, name);
  const executablePath: unknown = packaged
    ? await unpack(root, name)
    : createRequire(import.meta.url)("electron");
  assert(typeof executablePath === "string", "Electron が見つかりません");
  const app = await _electron.launch({
    executablePath,
    args: [
      `--user-data-dir=${root}`,
      "--lang=ja",
      "--disable-dev-shm-usage",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      ...(process.platform === "linux" ? ["--headless", "--ozone-platform=headless"] : []),
      ...(packaged ? [] : [path.join(desktop, "app")]),
    ],
    timeout,
  });
  try {
    const page = await app.firstWindow({ timeout });
    await page.waitForLoadState("domcontentloaded", { timeout });
    assert.equal(await app.evaluate(({ app: instance }) => instance.getPath("userData")), profile);
    assert.equal(page.url(), "game://app/index.html");
    assert.deepEqual(
      await page.evaluate(() => [
        document.documentElement.hasAttribute("data-demo"),
        typeof window.require,
        typeof window.desk?.load,
        "kaiiki" in window,
      ]),
      [demo, "undefined", "function", false],
    );
    await expect(page.locator("h1")).toBeVisible({ timeout });
    await expect(page.locator("#gl")).toHaveAttribute("width", /^[1-9][0-9]+$/, { timeout });
    await check(page, path.join(profile, "save", "profile.json"));
    assert.deepEqual(await page.pageErrors(), []);
    console.log(`${name}  ${await page.locator("h1").textContent()}`);
  } finally {
    await app.close();
  }
}

using root = mkdtempDisposableSync(path.join(tmpdir(), "nightjar-test-"));
await run(root.path, packaged, async (page, file) => {
  if ((await page.locator("html").getAttribute("lang")) === "en")
    await page.getByRole("button", { name: "日本語", exact: true }).press("Enter", { timeout });
  await page.getByRole("button", { name: "English", exact: true }).press("Enter", { timeout });
  await expect(page.locator("h1")).toHaveText("NIGHTJAR", { timeout });
  await expectLanguage(page, "en");
  expectFile(file, "en");
  const start = performance.now();
  await page.reload({ timeout });
  await expect(page.locator("h1")).toHaveText("NIGHTJAR", { timeout });
  console.log(`再読み込みと設定の復元  ${Math.round(performance.now() - start)} ms`);
});
await run(root.path, false, async (page, file) => {
  await expect(page.locator("h1")).toHaveText("NIGHTJAR", { timeout });
  await page.getByRole("button", { name: "日本語", exact: true }).press("Enter", { timeout });
  await expect(page.locator("h1")).toHaveText("ナイトジャー", { timeout });
  await expectLanguage(page, "ja");
  expectFile(file, "ja");
  expectFile(file + ".bak", "en");
  if (packaged) expectFile(path.join(root.path, "NightjarDemo/save/profile.json"), "en");
});
