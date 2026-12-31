import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // 外部フォントを取得できない環境でも遊べることを確認する。
  await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
});

test("初回起動から戦闘を開始し、一時停止して再開できる", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "ナイトジャー" })).toBeVisible();
  const music = page.waitForResponse((response) => response.url().endsWith("/snd/m_field.mp3"));
  await page.getByRole("button", { name: "はじめる" }).click();
  await page.getByRole("button", { name: "飛ばす" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-s", "play");
  expect((await music).headers()["content-type"]).toContain("audio/mpeg");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "戦闘に戻る" }).click();
  await expect(page.locator("body")).not.toHaveClass(/paused/);
  expect(errors).toEqual([]);
});

test("言語設定を保存し、再読み込み後も使える", async ({ page }) => {
  // 言語設定は DOM と保存データを検証する。背景の WebGL 描画は進めない。
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  await page.goto("/");
  await page.getByRole("button", { name: "English" }).press("Enter");
  await expect(page.getByRole("button", { name: "Begin" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "NIGHTJAR" })).toBeVisible();
  await page.getByRole("button", { name: "简体中文" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
});
