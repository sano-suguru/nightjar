import { test, expect, type Page } from "@playwright/test";

import { fresh } from "../src/save/profile";

test.beforeEach(async ({ page }) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

async function continueGame(
  page: Page,
  key: "nightjar" | "nightjar-demo" = "nightjar",
  done = ["m1"],
) {
  const profile = fresh("ja", false);
  profile.set.mute = true;
  profile.done.push(...done);
  profile.money = 60000;
  const { baseURL } = test.info().project.use;
  if (!baseURL) throw new Error("テストの実行先が未設定です");
  await page.context().setStorageState({
    cookies: [],
    origins: [
      {
        origin: new URL(baseURL).origin,
        localStorage: [{ name: key, value: JSON.stringify(profile) }],
      },
    ],
  });
  await page.goto("/");
  await page.getByRole("button", { name: "続きから" }).press("Enter");
}

async function expectDrawingReady(page: Page) {
  const error = await page.locator("#gl").evaluate((node) => {
    if (!(node instanceof HTMLCanvasElement)) throw new Error("描画領域がありません");
    const gl = node.getContext("webgl2");
    if (!gl || gl.isContextLost()) throw new Error("WebGL2 が使えません");
    return gl.getError();
  });
  expect(error).toBe(0);
}

async function startBattle(page: Page) {
  await page.getByRole("button", { name: "はじめる" }).press("Enter");
  await page.getByRole("button", { name: "飛ばす" }).press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-s", "play");
  await page.clock.runFor(34);
}

test.describe("WebGL2 の戦闘描画", () => {
  // SwiftShader の描画が競合しないよう、もう一方のワーカーには操作テストを任せる。
  test.describe.configure({ mode: "default" });

  test("初回起動から戦闘を開始し、一時停止して再開できる", async ({ page, baseURL }) => {
    const errors: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.protocol.startsWith("http") && url.origin !== baseURL) errors.push(url.href);
    });
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "ナイトジャー" })).toBeVisible();
    const music = page.waitForResponse((response) => response.url().endsWith("/snd/m_field.mp3"));
    await startBattle(page);
    await expect(page.locator("#hud")).toHaveAttribute("width", "800");
    await expectDrawingReady(page);
    await expect(page.locator("#pause")).toBeVisible();
    await expect(page.locator("#pad")).toBeHidden();
    await expect(page.locator("#hint")).toBeVisible();
    expect((await music).headers()["content-type"]).toContain("audio/mpeg");
    await page.keyboard.press("Escape");
    await expect(page.locator("#hint")).toBeHidden();
    await page.getByRole("button", { name: "戦闘に戻る" }).press("Enter");
    await expect(page.locator("body")).not.toHaveClass(/paused/);
    expect(errors).toEqual([]);
  });

  test("街の床板から昇降機に切り替えても床と動く壁を描画できる", async ({ page }) => {
    await page.setViewportSize({ width: 480, height: 270 });
    await continueGame(page, "nightjar", ["m1", "m2", "m3", "m4"]);
    await page.clock.runFor(34);
    await expectDrawingReady(page);
    await page.getByRole("button", { name: "依頼", exact: true }).press("Enter");
    await page.getByRole("button", { name: /十一万の名前/ }).press("Enter");
    await page.getByRole("button", { name: "出撃する" }).press("Enter");
    await page.getByRole("button", { name: "飛ばす" }).press("Enter");
    await expect(page.locator("body")).toHaveAttribute("data-s", "play");
    await page.clock.runFor(50);
    await expectDrawingReady(page);
  });

  test("描画が途切れたら復帰を待ち、プレイヤーが再開するまで一時停止する", async ({ page }) => {
    await page.setViewportSize({ width: 480, height: 270 });
    await page.goto("/");
    await startBattle(page);
    const canvas = page.locator("#gl");
    await expect(canvas).toHaveAttribute("width", "480");
    const loss = await canvas.evaluateHandle((node) => {
      if (!(node instanceof HTMLCanvasElement)) throw new Error("描画領域がありません");
      const extension = node.getContext("webgl2")?.getExtension("WEBGL_lose_context");
      if (!extension) throw new Error("WebGL の中断を再現できません");
      return extension;
    });
    const resume = page.getByRole("button", { name: "戦闘に戻る" });
    const retry = page.getByRole("button", { name: "最初からやり直す" });
    const warning = page.getByText(/描画が途切れました/);
    await loss.evaluate((extension) => extension.loseContext());
    await expect(resume).toBeDisabled();
    await expect(retry).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(resume).toBeVisible();
    await expect(warning).toHaveCount(0);
    await page.clock.fastForward(1500);
    await expect(warning).toBeVisible();
    await page.keyboard.press("p");
    await expect(resume).toBeVisible();
    await page.setViewportSize({ width: 520, height: 300 });
    await loss.evaluate((extension) => extension.restoreContext());
    await expect(resume).toBeEnabled();
    await expect(retry).toBeEnabled();
    await expect(warning).toHaveCount(0);
    await page.clock.runFor(17);
    await expect(canvas).toHaveAttribute("width", "520");
    await page.getByRole("checkbox", { name: "描画を軽くする" }).press("Space");
    await page.clock.runFor(17);
    await expect(canvas).toHaveAttribute("width", "312");
    await expectDrawingReady(page);
    await resume.press("Enter");
    await expect(resume).toHaveCount(0);
    for (let i = 0; i < 5; i++) await page.clock.fastForward(220);
    await expect(canvas).toHaveAttribute("width", "260");
    await expect(page.locator("#hud")).toHaveAttribute("width", "520");
    await expectDrawingReady(page);
  });
});

test.describe("タッチ操作", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("戦闘中の弾数表示とタップでの一時停止", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "はじめる" }).tap();
    await page.getByRole("button", { name: "飛ばす" }).tap();
    const ammo = page.locator("#pad [data-k=r] small");
    await expect(ammo).toBeVisible();
    await expect(ammo).toHaveText("260");
    await page.locator("#pause").tap();
    await expect(ammo).toBeHidden();
    await expect(page.getByRole("button", { name: "戦闘に戻る" })).toBeVisible();
  });
});

test("言語設定を保存し、再読み込み後も使える", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "English" }).press("Enter");
  await expect(page.getByRole("button", { name: "Begin" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "NIGHTJAR" })).toBeVisible();
  await page.getByRole("button", { name: "简体中文" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
});

test("設定を操作してもフォーカスが残り、再起動時も音量・消音・軽量描画が保存される", async ({
  page,
}) => {
  await page.goto("/");
  const help = page.getByRole("button", { name: "操作", exact: true });
  await help.press("Enter");
  const volume = page.getByRole("slider", { name: /効果音/ });
  await volume.press("ArrowLeft");
  await expect(volume).toHaveValue("7");
  await expect(volume).toBeFocused();
  const lite = page.getByRole("checkbox", { name: "描画を軽くする" });
  await lite.press("Space");
  await expect(lite).toBeChecked();
  await expect(lite).toBeFocused();
  const mute = page.getByRole("checkbox", { name: "音を消す" });
  await mute.press("Space");
  await expect(mute).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(help).toBeVisible();
  await page.reload();
  const sounds: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".mp3")) sounds.push(request.url());
  });
  await help.press("Enter");
  await expect(volume).toHaveValue("7");
  await expect(lite).toBeChecked();
  await expect(mute).toBeChecked();
  expect(sounds).toEqual([]);
  const titleMusic = page.waitForResponse("**/snd/m_title.mp3");
  await mute.press("Space");
  expect((await titleMusic).ok()).toBe(true);
});

test("割り当て済みキーは入れ替え、Escape で再割り当てだけを取り消せる", async ({ page }) => {
  const keys = async () => {
    await page.getByRole("button", { name: "設定を開く" }).press("Enter");
    await page.getByRole("button", { name: "キーを変える" }).press("Enter");
  };
  await continueGame(page);
  await keys();
  const up = page.getByRole("button", { name: /上へ/ });
  const left = page.getByRole("button", { name: /左へ/ });
  await up.press("Enter");
  await expect(up).toContainText("キーを押す");
  await page.keyboard.press("a");
  await expect(up).toContainText("A");
  await expect(left).toContainText("W");
  await up.press("Enter");
  await page.keyboard.press("Escape");
  await expect(up).toContainText("A");
  await page.reload();
  await page.getByRole("button", { name: "続きから" }).press("Enter");
  await keys();
  await expect(left).toContainText("W");
  await page.getByRole("button", { name: "元に戻す" }).press("Enter");
  await expect(up).toContainText("W");
});

test("部品ごとに購入確認を行い、支払いと装備を保存する", async ({ page }) => {
  await continueGame(page);
  const garage = page.getByRole("button", { name: "機体", exact: true });
  await garage.press("Enter");
  const machineGun = page.getByRole("button", { name: /砕氷機関砲/ });
  await machineGun.press("Enter");
  await page.getByRole("button", { name: "26,000で買う" }).press("Enter");
  const confirm = page.getByRole("button", { name: "押して確定" });
  await expect(confirm).toBeVisible();
  await page.getByRole("button", { name: /解体散弾砲/ }).press("Enter");
  await expect(confirm).toHaveCount(0);
  await expect(page.getByRole("button", { name: "34,000で買う" })).toBeVisible();
  await machineGun.press("Enter");
  await page.getByRole("button", { name: "26,000で買う" }).press("Enter");
  await confirm.press("Enter");
  await expect(machineGun).toContainText("装備中");
  await page.reload();
  await page.getByRole("button", { name: "続きから" }).press("Enter");
  await garage.press("Enter");
  await expect(machineGun).toContainText("装備中");
  await expect(page.locator(".money")).toContainText("34,000");
});

test("再受注の条件を変えると報酬が更新され、整備から戻っても引き継がれる", async ({ page }) => {
  await continueGame(page);
  await page.getByRole("button", { name: "依頼", exact: true }).press("Enter");
  await page.getByRole("button", { name: /配管区の無人機/ }).press("Enter");
  const pay = page.locator(".big b");
  await expect(pay).toHaveText("20,800");
  await page.locator("details.cond summary").press("Enter");
  const cold = page.getByRole("checkbox", { name: /ディープフリーズ/ });
  await cold.press("Space");
  await expect(pay).toHaveText("40,560");
  await page.getByRole("button", { name: "機体を組む" }).press("Enter");
  await page.keyboard.press("Escape");
  await expect(cold).toBeChecked();
  await expect(pay).toHaveText("40,560");
});

test("体験版から引き継いだ記録の既読状態は製品版だけに保存する", async ({ page }) => {
  await continueGame(page, "nightjar-demo");
  await expect(page.locator("#saveNotice")).toHaveText("体験版の記録を引き継ぎました。");
  const demo = await page.evaluate(() => localStorage.getItem("nightjar-demo"));
  const board = page.getByRole("button", { name: "依頼", exact: true });
  await board.press("Enter");
  await page.getByRole("button", { name: /記録 新着/ }).press("Enter");
  await expect(page.locator(".recs details[open] .new").first()).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "続きから" }).press("Enter");
  await board.press("Enter");
  await page.getByRole("button", { name: "記録", exact: true }).press("Enter");
  await expect(page.locator(".recs summary").first()).toBeVisible();
  await expect(page.locator(".recs .new")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("nightjar-demo"))).toBe(demo);
});
