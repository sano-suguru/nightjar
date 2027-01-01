import { appendFile } from "node:fs/promises";

import { chromium, type Browser, type Page } from "@playwright/test";
import { createServer } from "vite";

import type { Renderer } from "../src/render/gl";

declare const kaiiki: {
  R?: Renderer;
  go(id: string): void;
  snd: { mute(value: boolean): void };
};
declare function nextFrame(): void;

const metal = process.argv.includes("--metal");
const trials = metal ? 32 : 11;
const sizes = [{ width: 800, height: 500 }];
if (metal) sizes.push({ width: 1920, height: 1080 });
const scenes = { m1: "第三配管区", n2: "大竪坑", k2: "アズマ 居住塔" };

async function prepare(page: Page, url: string, scene: string) {
  await page.addInitScript(() => {
    let seed = 8412,
      tick = 0;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const callbacks: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (callback) => callbacks.push(callback);
    Object.assign(window, {
      nextFrame() {
        const now = (tick++ * 1000) / 60;
        for (const callback of callbacks.splice(0)) callback(now);
      },
    });
  });
  await page.goto(url);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("Missing viewport");
  return page.evaluateHandle(
    async ({ id, requireMetal, width, height }) => {
      kaiiki.snd.mute(true);
      kaiiki.go(id);
      await document.fonts.ready;
      nextFrame();
      nextFrame();
      const r = kaiiki.R;
      if (!r) throw new Error("WebGL 2 initialization failed");
      const gl = r.gl;
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const device = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown";
      if (requireMetal && !device.includes("ANGLE Metal Renderer: Apple"))
        throw new Error("Apple Metal required, got " + device);

      let draws = 0;
      const draw = r.draw.bind(r);
      r.draw = (...args) => {
        draws++;
        draw(...args);
      };
      async function batch() {
        const frames = 8;
        draws = 0;
        const start = performance.now();
        for (let i = 0; i < frames; i++) nextFrame();
        const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!fence) throw new Error("WebGL sync failed");
        gl.flush();
        try {
          while (true) {
            await new Promise((resolve) => setTimeout(resolve, 1));
            const status = gl.clientWaitSync(fence, 0, 0);
            if (status === gl.WAIT_FAILED || performance.now() - start > 30000)
              throw new Error("WebGL wait failed");
            if (status !== gl.TIMEOUT_EXPIRED) break;
          }
          const time = performance.now() - start;
          if (
            draws !== frames ||
            gl.drawingBufferWidth !== width ||
            gl.drawingBufferHeight !== height ||
            gl.isContextLost() ||
            gl.getError() !== gl.NO_ERROR
          )
            throw new Error("Invalid frame in " + id);
          return time / frames;
        } finally {
          gl.deleteSync(fence);
        }
      }
      await batch();
      return { device, batch };
    },
    { id: scene, requireMetal: metal, ...viewport },
  );
}

async function serve(root: string) {
  const server = await createServer({
    root,
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
  });
  await server.listen();
  return server;
}

async function openScene(
  browser: Browser,
  url: string,
  viewport: { width: number; height: number },
  scene: string,
) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    locale: "ja-JP",
    reducedMotion: "reduce",
  });
  const probe = await prepare(page, url, scene);
  const device = await probe.evaluate((view) => view.device);
  const samples: number[] = [];
  return {
    page,
    device,
    samples,
    async run() {
      samples.push(await probe.evaluate((view) => view.batch()));
    },
  };
}

const base = process.env["BENCHMARK_BASE"];
const servers = [];
try {
  if (base) servers.push({ label: "変更前", server: await serve(base) });
  servers.push({ label: base ? "変更後" : "対象", server: await serve(".") });
  const browser = await chromium.launch(
    metal ? { headless: false, channel: "chromium", args: ["--use-angle=metal"] } : {},
  );
  try {
    const rows = [];
    const devices = new Set<string>();
    for (const viewport of sizes) {
      for (const [id, name] of Object.entries(scenes)) {
        const runs = [];
        for (const { label, server } of servers) {
          const url = server.resolvedUrls?.local[0];
          if (!url) throw new Error("No local benchmark server");
          runs.push({ label, ...(await openScene(browser, url, viewport, id)) });
        }
        for (let i = 0; i < trials; i++) {
          for (const run of i % 2 === 0 ? runs : runs.toReversed()) await run.run();
        }
        for (const { label, page, device, samples } of runs) {
          const [error] = await page.pageErrors();
          if (error) throw error;
          await page.close();
          devices.add(device);
          const size = viewport.width + "×" + viewport.height;
          console.log(id, size, label, device, samples.map((ms) => ms.toFixed(2)).join(" "));
          const times = samples.toSorted((a, b) => a - b);
          const stat = (q: number) => times.at(Math.ceil(q * times.length) - 1)?.toFixed(2);
          rows.push(["", size, name, label, stat(0.5), stat(0.9), ""].join(" | ").trim());
        }
      }
    }
    if (devices.size !== 1) throw new Error("WebGL device changed during benchmark");
    const summary = [
      "## WebGL 2 · Chromium " + browser.version(),
      "",
      [...devices].join(""),
      "",
      "ゲーム内の時間を毎回1/60秒進め、8フレームずつWebGLの描画完了まで計測します。初回を除く" +
        trials +
        "組の1フレームあたりの時間で、画面表示の待ち時間は含みません。",
      "",
      "| 解像度 | 場面 | 対象 | 中央値 (ms) | p90 (ms) |",
      "| --- | --- | --- | ---: | ---: |",
      ...rows,
      "",
    ].join("\n");
    console.log(summary);
    const file = process.env["GITHUB_STEP_SUMMARY"];
    if (file) await appendFile(file, summary);
  } finally {
    await browser.close();
  }
} finally {
  await Promise.all(servers.map(({ server }) => server.close()));
}
