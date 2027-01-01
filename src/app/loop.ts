import { h, render as mount } from "preact";

import { tr } from "../i18n/i18n";
import { MIN_QUALITY } from "../render/adaptive-quality";
import { renderBattle, trackPlayer } from "../render/battle";
import { Display } from "../render/display";
import { element } from "../ui/elements";
import { stageView, townView } from "./background";
import type { Session } from "./session";

const MOOD: Record<string, [number, number, number, number]> = {
  k1: [0.4, 0.38, 0.37, 0],
  k2: [0.46, 0.49, 0.56, 0.2],
  r2: [0.54, 0.56, 0.62, 0.35],
  range: [0.78, 0.8, 0.83, 0.05],
  m1: [0.76, 0.79, 0.84, 0.15],
  m2: [1.02, 1.0, 0.96, 0.04],
  n1: [0.7, 0.71, 0.74, 0.12],
  m3: [0.8, 0.74, 0.72, 0.2],
  r1: [0.54, 0.56, 0.62, 0.35],
  n2: [0.8, 0.82, 0.86, 0.06],
  m4: [0.72, 0.75, 0.82, 0.85],
  m5: [0.52, 0.55, 0.63, 0.4],
  f1: [0.86, 0.85, 0.86, 0.16],
  f2: [0.5, 0.53, 0.62, 0.7],
  f3: [0.6, 0.6, 0.66, 0.5],
  q1: [0.44, 0.44, 0.5, 0.25],
  q2: [0.66, 0.71, 0.82, 1],
  q3: [0.8, 0.68, 0.62, 0.3],
  s5: [0.5, 0.48, 0.5, 0.22],
};

export function start(app: Session) {
  const { inp, hud, view, snd } = app;
  let prev = 0,
    skippedMs = 0,
    pendingDt = 0,
    time = 0,
    lostT = 0;
  function insets() {
    const c = getComputedStyle(element("#safe", HTMLElement));
    hud.ins = {
      t: parseFloat(c.paddingTop) || 0,
      r: parseFloat(c.paddingRight) || 0,
      b: parseFloat(c.paddingBottom) || 0,
      l: parseFloat(c.paddingLeft) || 0,
    };
  }
  addEventListener("resize", () => {
    app.display?.measure();
    app.needsFrame = true;
    insets();
    inp.clear();
  });
  // 端末を回したら、持ち替える間は止めておく
  matchMedia("(orientation:portrait)").addEventListener("change", () => {
    insets();
    if (inp.touch) app.pause(true);
  });

  function level(d: Display) {
    if (app.game && app.screen === "play") return app.game.w;
    return app.scene?.world ?? (app.inTown ? app.town : d.stage);
  }

  function frame(now: number) {
    const { display } = app;
    if (!display) return;
    const { renderer: R, signs } = display;
    requestAnimationFrame(frame);
    const intervalMs = now - prev;
    const raw = Math.min(0.1, intervalMs / 1000);
    inp.poll(raw);
    prev = now;
    if (app.drawing !== "ready" || R.gl.isContextLost()) return;

    if (app.paused && !app.needsFrame) {
      snd.tick();
      return;
    }
    if (!app.paused) time += raw;
    const current = level(display);
    const loaded = R.scar === current.scar;
    const playing = app.screen === "play" && !app.paused;
    const limit = app.screen === "title" ? 1 : playing && R.quality <= MIN_QUALITY ? 2 : 0;
    let ready = R.frames.ready(limit, app.needsFrame || !loaded);
    if (app.screen !== "play" || !loaded) skippedMs = pendingDt = 0;
    if (!ready && !playing) {
      snd.tick();
      return;
    }
    app.needsFrame = false;
    const frameMs = skippedMs + intervalMs;
    if (playing && ready && loaded) display.adapt(frameMs);
    skippedMs = ready ? 0 : frameMs;
    display.fit(hud, inp.touch);
    const changed = display.load(current);
    if (changed && app.screen !== "play") R.zoom = 0;
    R.begin();
    if (app.game && app.screen === "play") {
      const g = app.game;
      if (changed) {
        R.camX = g.p.x;
        R.camY = g.p.y;
      }
      R.zoom = Math.max(0.8, Math.sqrt(R.w * R.h) / (inp.touch ? 590 : 660));
      const m = MOOD[app.mission.id];
      if (!m) throw new Error(`照明が未設定です: ${app.mission.id}`);
      R.amb = [m[0], m[1], m[2]];
      R.storm = m[3];
      R.snow = app.mission.map === "mill" ? 0 : app.mission.map === "lift" ? 0.3 : 1;
      {
        const w = g.wh?.mood();
        if (w) {
          R.amb = [w[0], w[1], w[2]];
          R.storm = w[3];
          R.snow = w[4];
        }
      }
      if (g.dark > 0) {
        const k = 1 - 0.5 * Math.min(1, g.dark, (17 - g.dark) * 1.2);
        R.amb = [m[0] * k, m[1] * k, m[2] * k];
      }
      const boss =
        (app.mission.type === "duel" && !g.objText.startsWith("とどめ")) ||
        (g.wh && g.wh.boss()) ||
        (g.boss && !g.boss.dead);
      if (g.alt?.kind === "quiet") g.heat = 0;
      snd.level = boss ? 2 : g.heat > 0 ? 1 : 0;
      if (!app.paused)
        snd.music(g.result ? "field" : boss ? "boss" : g.heat > 0 ? "battle" : "field", 2.2);
      let dt = 0;
      if (!app.paused) {
        app.acc += raw;
        let n = 0;
        while (app.acc >= 1 / 60 && n++ < 4) {
          const previous = g.w;
          g.step(1 / 60, R);
          if (g.w !== previous) {
            skippedMs = pendingDt = 0;
            ready = R.frames.ready(limit, true);
            display.load(g.w);
            [R.camX, R.camY] = g.w.start;
          }
          dt += 1 / 60;
          app.acc -= 1 / 60;
        }
        if (n >= 4) app.acc = 0;
        trackPlayer(g, R, raw);
      }
      R.dim = g.p.dead ? Math.min(0.45, (2.8 - g.ended) * 0.2) : 0;
      renderBattle(g, R, dt, signs.uv);
      pendingDt += dt;
      if (ready) {
        R.draw(time, pendingDt, g.p.x, g.p.y);
        pendingDt = 0;
        hud.draw(g, R, inp.touch, Math.min(0.1, frameMs / 1000));
      }
      if (inp.touch) app.touch.update(g);
      if (g.result && g.ended <= 0) app.finish();
    } else if (app.scene && app.screen === "film") {
      if (app.scene.render(R, time, raw)) app.skip();
      else R.draw(time, raw, app.scene.px, app.scene.py);
    } else if (app.film && app.screen === "film") {
      if (app.film.render(R, display.stage, signs.uv, time, raw)) app.skip();
      else R.draw(time, raw, app.film.px, app.film.py);
    } else if (app.inTown) townView(app, R, signs.uv, time, raw);
    else {
      R.snow = 1;
      stageView(app, display, time, raw);
    }
    app.tutorial.update(app, time);
    snd.tick();
  }
  function startDrawing(now: number) {
    try {
      app.display = new Display(view, app.save.set.lite, inp.touch);
    } catch (e) {
      mount(
        h(
          "div",
          { class: "sheet mid" },
          h("h2", null, tr("描画を始められません")),
          h(
            "p",
            null,
            tr(
              "このブラウザでは WebGL2 が使えないようです。別のブラウザか、別の端末でお試しください。",
            ),
          ),
        ),
        app.ui,
      );
      console.error(e);
      return;
    }
    frame(now);
  }

  view.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    app.drawing = "interrupted";
    app.pause(true);
    clearTimeout(lostT);
    lostT = window.setTimeout(() => {
      app.drawing = "stalled";
      if (app.paused) app.render();
    }, 1500);
  });
  view.addEventListener("webglcontextrestored", () => {
    clearTimeout(lostT);
    try {
      if (app.display) app.display.restore(level(app.display));
      app.drawing = "ready";
      app.needsFrame = true;
    } catch (error) {
      app.drawing = "stalled";
      console.error(error);
    }
    if (app.paused) app.render();
  });
  insets();
  snd.mute(app.save.set.mute);
  app.applySettings();
  app.mode();
  app.town.repair(app.save.wear);
  app.show("title");
  if (app.saves.notice) app.notices.save(app.saves.notice);
  requestAnimationFrame(() => requestAnimationFrame(startDrawing));
}
