import { element } from "../ui/elements";
import type { Session } from "./session";

export function bindControls(app: Session) {
  app.ui.addEventListener(
    "click",
    (e) => {
      if (e.target instanceof Element && e.target.closest("button")) {
        app.snd.unlock();
        app.snd.play("ui");
      }
    },
    true,
  );
  // コントローラーでの画面操作。向いた方向で一番近いものへ移る
  const items = () =>
    [...app.ui.querySelectorAll<HTMLElement>("button:not(:disabled),input,summary")].filter(
      (e) => e.offsetParent,
    );
  app.inp.onNav = (x, y) => {
    const l = items(),
      c = document.activeElement;
    if (!l[0]) return;
    if (!(c instanceof HTMLElement) || !l.includes(c)) {
      l[0].focus();
      return;
    }
    if (x && c instanceof HTMLInputElement && c.type === "range") {
      c.value = String(+c.value + x);
      c.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    const a = c.getBoundingClientRect(),
      ax = a.x + a.width / 2,
      ay = a.y + a.height / 2;
    let best: HTMLElement | null = null,
      bd = 1e9;
    for (const e of l) {
      if (e === c) continue;
      const b = e.getBoundingClientRect(),
        dx = b.x + b.width / 2 - ax,
        dy = b.y + b.height / 2 - ay,
        f = dx * x + dy * y;
      if (f < 6) continue;
      const d = f + Math.abs(x ? dy : dx) * (x ? 3 : 0.6);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (best) {
      best.focus();
      best.scrollIntoView({ block: "nearest" });
      app.snd.play("ui");
    }
    if (y) {
      const s = app.ui.querySelector<HTMLElement>(".scroll");
      if (s && !s.contains(best)) s.scrollBy({ top: y * 90 });
    }
  };
  app.inp.onOk = () => {
    app.snd.unlock();
    if (app.screen === "film" || app.screen === "launch") {
      app.skip();
      return;
    }
    const c = document.activeElement,
      l = items();
    (c instanceof HTMLElement && l.includes(c)
      ? c
      : l.find((e) => e.classList.contains("go") || e.classList.contains("red")) || l[0]
    )?.click();
  };
  addEventListener("keydown", (e) => {
    const y = { PageDown: 1, PageUp: -1, ArrowDown: 0.25, ArrowUp: -0.25 }[e.code],
      s =
        app.ui.querySelector<HTMLElement>(".scroll") || app.ui.querySelector<HTMLElement>(".sheet");
    if (y && s && !app.inp.active && !(e.target instanceof HTMLInputElement)) {
      s.scrollBy({ top: s.clientHeight * 0.8 * y });
      e.preventDefault();
    }
  });
  app.inp.onBack = () => {
    dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", cancelable: true }));
  };
  addEventListener("pointerdown", () => app.snd.unlock(), true);
  addEventListener("keydown", () => app.snd.unlock(), true);
  app.actEl.addEventListener("click", () => {
    app.snd.unlock();
    app.dialogue.advance();
  });
  app.dialogue.panel.addEventListener("click", () => app.dialogue.advance());
  app.quick.addEventListener("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-act]") : null;
    if (!b || app.screen !== "town") return;
    app.snd.unlock();
    app.snd.play("ui");
    const action = b.dataset["act"];
    if (action === "base" || action === "garage" || action === "menu") app.actions[action]();
  });
  app.inp.onUse = () => {
    if (app.screen === "town") app.dialogue.advance();
  };
  app.inp.onTap = (x, y) => {
    if (app.screen !== "town") return;
    if (app.dialogue.active) {
      app.dialogue.advance();
      return;
    }
    const kx = x / app.hud.k,
      ky = y / app.hud.k,
      l = app.overlay.tags.find((q) => Math.abs(kx - q.x) < q.w / 2 + 8 && Math.abs(ky - q.y) < 22);
    if (l) {
      if (l.s === app.town.near) app.town.onUse(l.s);
      else app.town.walk(l.s);
      return;
    }
    if (app.display) app.town.tap(app.display.renderer, x, y);
  };
  app.town.onUse = (spot) => app.dialogue.use(spot);

  addEventListener("keydown", (e) => {
    if (
      (app.screen === "film" || app.screen === "launch") &&
      (e.code === "Escape" || e.code === "Enter" || e.code === "Space") &&
      !e.repeat &&
      !(e.target instanceof HTMLButtonElement)
    ) {
      e.preventDefault();
      app.skip();
    }
  });
  element("#pause", HTMLButtonElement).addEventListener("click", () => app.pause(true));
  for (const b of app.pad.querySelectorAll<HTMLElement>("[data-k]")) {
    const k = b.dataset["k"];
    if (k === "r" || k === "l" || k === "b" || k === "dash" || k === "repair")
      app.inp.bindButton(b, k);
  }
  app.inp.onPause = () => {
    if (app.screen === "town") {
      if (app.dialogue.active) app.dialogue.close();
      else app.show("menu");
    } else app.pause(true);
  };
  app.inp.onMute = () => {
    app.save.set.mute = !app.save.set.mute;
    app.snd.mute(app.save.set.mute);
    app.store();
  };
  app.inp.onMode = () => app.mode();
  addEventListener("keydown", (e) => {
    if (
      e.code === "Escape" &&
      !e.defaultPrevented &&
      [
        "base",
        "brief",
        "garage",
        "records",
        "help",
        "menu",
        "hatch",
        "keys",
        "confirmLap",
      ].includes(app.screen)
    ) {
      e.preventDefault();
      if (app.screen === "help") app.actions.back();
      else if (app.screen === "keys") app.actions.menu();
      else if (app.screen === "garage" && app.back === "brief") app.actions.tobrief();
      else app.show(app.screen === "brief" ? "base" : "town");
      return;
    }
    if (app.paused && !e.defaultPrevented && (e.code === "Escape" || e.code === "KeyP")) {
      e.preventDefault();
      if (!e.repeat) app.actions.resume();
    }
  });
  document.addEventListener("fullscreenchange", () => {
    if (app.screen === "menu") app.render();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (app.screen === "play") app.pause(true);
      else app.snd.pause(true);
    } else if (!app.paused) app.snd.pause(false);
  });
}
