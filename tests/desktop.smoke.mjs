import assert from "node:assert/strict";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import { _electron, expect } from "@playwright/test";

const desktop = path.resolve(import.meta.dirname, "../desktop");
const requireDesktop = createRequire(path.join(desktop, "package.json"));
const timeout = 30000;
const packaged = process.argv.includes("--packaged");

async function unpack(root, name) {
  const { extract } = requireDesktop("@electron-internal/extract-zip");
  const { version } = requireDesktop("./app/package.json");
  const [os, file] =
    process.platform === "win32" ? ["Windows", "Nightjar.exe"] : ["Linux", "nightjar"];
  const zip = path.join(desktop, "out/release", `${name}-${version}-${os}-x64.zip`);
  const dir = path.join(root, "packages");
  await extract(zip, { dir });
  return path.join(dir, `${name}-${os}`, file);
}

function expectLanguage(page, lang) {
  return expect
    .poll(() => page.evaluate(() => JSON.parse(window.desk.load().current)?.set.lang), { timeout })
    .toBe(lang);
}

async function run(root, demo, check) {
  const name = demo ? "NightjarDemo" : "Nightjar";
  const profile = path.join(root, name);
  const app = await _electron.launch({
    executablePath: packaged ? await unpack(root, name) : requireDesktop("electron"),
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
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.waitForLoadState("domcontentloaded", { timeout });
    assert.equal(await app.evaluate(({ app: instance }) => instance.getPath("userData")), profile);
    assert.equal(page.url(), "game://app/index.html");
    assert.deepEqual(
      await page.evaluate(() => [
        document.documentElement.hasAttribute("data-demo"),
        typeof window.require,
        typeof window.desk?.load,
        typeof window.kaiiki,
      ]),
      [demo, "undefined", "function", "undefined"],
    );
    await expect(page.locator("h1")).toBeVisible({ timeout });
    await expect(page.locator("#gl")).toHaveAttribute("width", /^[1-9][0-9]+$/, { timeout });
    await check(page, path.join(profile, "save", "profile.json"));
    assert.deepEqual(errors, []);
    console.log(`${name}  ${await page.locator("h1").textContent()}`);
  } finally {
    await app.close();
  }
}

const root = mkdtempDisposableSync(path.join(tmpdir(), "nightjar-test-"));
try {
  await run(root.path, packaged, async (page, file) => {
    if ((await page.locator("html").getAttribute("lang")) === "en")
      await page.getByRole("button", { name: "日本語", exact: true }).press("Enter", { timeout });
    await page.getByRole("button", { name: "English", exact: true }).press("Enter", { timeout });
    await expect(page.locator("h1")).toHaveText("NIGHTJAR", { timeout });
    await expectLanguage(page, "en");
    assert.equal(JSON.parse(readFileSync(file, "utf8")).set.lang, "en");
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
    assert.equal(JSON.parse(readFileSync(file, "utf8")).set.lang, "ja");
    assert.equal(JSON.parse(readFileSync(file + ".bak", "utf8")).set.lang, "en");
    if (packaged)
      assert.equal(
        JSON.parse(readFileSync(path.join(root.path, "NightjarDemo/save/profile.json"), "utf8")).set
          .lang,
        "en",
      );
  });
} finally {
  root.remove();
}
