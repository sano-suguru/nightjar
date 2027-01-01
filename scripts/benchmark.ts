import { appendFile } from "node:fs/promises";

import { chromium, type Page } from "@playwright/test";
import { createServer } from "vite";

import type { Renderer } from "../src/render/gl";

declare const kaiiki: {
  R?: Renderer;
  go(id: string): void;
  snd: { mute(value: boolean): void };
};
declare function nextFrame(): void;

const metal = process.argv.includes("--metal");
const viewport = { width: 800, height: 500 };
const scenes = ["m1", "n2", "k2"];

async function measure(page: Page, url: string, scene: string) {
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
  return page.evaluate(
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
      const samples = [];
      for (let i = 0; i < 11; i++) samples.push(await batch());
      return { device, samples };
    },
    { id: scene, requireMetal: metal, ...viewport },
  );
}

const server = await createServer({
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
});
try {
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("No local benchmark server");
  const browser = await chromium.launch(
    metal ? { headless: false, channel: "chromium", args: ["--use-angle=metal"] } : {},
  );
  try {
    const report = [
      "## WebGL 2 · " +
        viewport.width +
        " × " +
        viewport.height +
        " · Chromium " +
        browser.version(),
      "",
      "固定60 Hzで戦闘を進め、8フレームずつ描画完了まで計測。初回を除く11組の1フレームあたりの時間です。",
      "",
      "| 場面 | 描画デバイス | 中央値 (ms) | p90 (ms) |",
      "| --- | --- | ---: | ---: |",
    ];
    for (const scene of scenes) {
      const page = await browser.newPage({
        viewport,
        deviceScaleFactor: 1,
        locale: "ja-JP",
        reducedMotion: "reduce",
      });
      const result = await measure(page, url, scene);
      const [error] = await page.pageErrors();
      if (error) throw error;
      await page.close();
      console.log(scene, JSON.stringify(result));
      const times = result.samples.toSorted((a, b) => a - b);
      report.push(
        ["", scene, result.device, times[5]?.toFixed(2), times[9]?.toFixed(2), ""]
          .join(" | ")
          .trim(),
      );
    }
    const summary = report.join("\n") + "\n";
    console.log(summary);
    const file = process.env["GITHUB_STEP_SUMMARY"];
    if (file) await appendFile(file, summary);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
