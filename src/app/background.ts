import { spec } from "../content/equipment";
import { MX, MY } from "../game/town";
import type { Display } from "../render/display";
import type { Renderer } from "../render/gl";
import { mech } from "../render/models";
import { type AtlasUV, builder, paint, shifted, OX, OY } from "../world/shaftmap";
import type { Session } from "./session";

export function stageView(app: Session, d: Display, t: number, dt: number) {
  const { save, screen } = app;
  const { renderer: R, stage } = d;
  const W = R.w,
    H = R.h,
    wide = W > 820,
    x = OX,
    y = OY - 1800,
    gar = screen === "garage",
    ti = screen === "title",
    z = ti
      ? Math.sqrt(W * H) / (wide ? 1350 : 1080)
      : Math.min(W, H * 0.9) / (gar ? (wide ? 190 : 118) : 300),
    tx = wide ? (ti ? 0.6 : 0.72) : 0.5,
    ty = wide ? 0.56 : ti ? 0.62 : gar ? 0.2 : 0.26,
    q = Math.min(1, dt * 3.2),
    f = (a: number, b: number) => (Math.abs(a - b) > 4000 ? b : a + (b - a) * q);
  const zz = f(R.zoom, z) || z;
  R.zoom = zz;
  R.tilt = f(R.tilt, ti ? 0.82 : 0.5);
  R.camX = x - ((tx - 0.5) * W) / zz + (ti ? Math.sin(t * 0.06) * 34 : 0);
  R.camY = y - 14 - ((ty - 0.5) * H) / zz + (ti ? Math.sin(t * 0.045) * 34 : 0);
  R.offX = R.offY = R.speed = 0;
  R.storm = ti ? 0.42 : 0.2;
  R.amb = [0.7, 0.72, 0.76];
  R.dim = 0;
  R.beams = stage.beams;
  R.cuts = [];
  stage.render(R, t, dt);
  const o = shifted(R);
  paint(o, d.signs.uv);
  builder(o, -2300 + ((t * 46) % 5200), -1750, -900, -0.06, t, 1);
  const s = spec(save.lo),
    a = Math.PI / 2 + (gar ? Math.sin(t * 0.35) * 1.1 + 0.4 : Math.sin(t * 0.23) * 0.22 + 0.3);
  mech(
    R,
    {
      wing: true,
      x,
      y,
      z: 0,
      leg: a - (gar ? 0 : 0.3),
      aim: a,
      phase: 0,
      flash: 0,
      rec: [0, 0, 0],
      slash: 0,
      boost: 0.1,
      tone: [0.84, 0.85, 0.87],
      trim: [0.24, 0.27, 0.33],
      eye: [0.75, 0.92, 1],
      t,
      lag: a + Math.PI + Math.sin(t * 0.9) * 0.12,
    },
    s,
  );
  R.addLight(x + 34, y + 44, 40, 150, 0.22, 0.23, 0.26);
  R.addLight(x - 95, y - 10, 14, 120, 0.5, 0.11, 0.06);
  R.draw(t, dt, x, y, ti);
}

export function townView(app: Session, R: Renderer, uv: AtlasUV, t: number, dt: number) {
  const { town, save, inp, snd, dialogue } = app;
  const W = R.w,
    H = R.h,
    wide = W > 820 || (W > H && W > 560),
    q = 1 - Math.exp(-dt * (app.screen === "launch" ? 2.2 : 5)),
    walk = app.screen === "town",
    u = Math.min(W, H);
  if (walk && !dialogue.active) town.step(dt, inp);
  else town.halt();
  const { screen } = app;
  let x = town.x,
    y = town.y - 8,
    z = Math.max(3.6, Math.sqrt(W * H) / (wide ? 158 : 126)),
    tl = 0.92,
    tx = 0.5,
    ty = 0.62;
  const sheet = !walk && screen !== "launch" && screen !== "menu" && screen !== "hatch";
  if (walk) {
    x += town.vx * 0.22;
    y += town.vy * 0.16;
    if (dialogue.active && town.near) {
      x = (x + town.near.tx) / 2;
      y = (y + town.near.ty) / 2 - 3;
      z *= 1.32;
    }
    if (wide && town.y > 560 && Math.abs(town.x - MX) < 110) {
      z *= 0.86;
      y -= 26;
    }
    const v = town.x > 640 && town.x < 860 && town.y > 424;
    if (v) {
      z *= 0.66;
      y += 6;
    }
  } else if (screen === "garage" || screen === "hatch") {
    x = MX;
    y = MY - 14;
    z = u / (screen === "hatch" ? 120 : wide ? 105 : 74);
  } else if (screen === "result") {
    x = MX + 6;
    y = MY - 10;
    z = u / 150;
  } else if (screen === "records") {
    x = 350;
    y = 298;
    z = u / 86;
  } else if (screen === "base" || screen === "brief") {
    x = 247;
    y = 303;
    z = u / 118;
  }
  if (screen === "launch") {
    const L = town.launch,
      a = Math.min(1, L / 1.6);
    x = MX;
    y = Math.max(MY - 6, Math.min(town.mz, 900)) + 8 + a * 14;
    z = u / (118 + Math.max(0, L - 1.5) * 34);
    tl = 0.9 + 0.1 * a;
  }
  if (sheet) {
    tx = wide ? 0.72 : 0.5;
    ty = wide ? 0.54 : 0.2;
  }
  if (!R.zoom) {
    R.zoom = z * (screen === "launch" ? 1 : 0.8);
    R.tilt = tl;
    R.camX = x;
    R.camY = y;
  }
  R.zoom += (z - R.zoom) * q;
  R.tilt += (tl - R.tilt) * q;
  const gx = x - ((tx - 0.5) * W) / R.zoom,
    gy = y - ((ty - 0.5) * H) / R.zoom;
  if (Math.hypot(gx - R.camX, gy - R.camY) > 420) {
    R.camX = gx;
    R.camY = gy;
  }
  R.camX += (gx - R.camX) * q;
  R.camY += (gy - R.camY) * q;
  if (screen === "launch") {
    const o = town.launch,
      L = (town.launch += dt);
    if (o < 0.3 && L >= 0.3) {
      snd.play("clamp");
      town.bow = 2.4;
    }
    if (o < 0.5 && L >= 0.5) snd.play("gate");
    town.gate = Math.min(1, Math.max(0, (L - 0.5) / 1.1));
    if (o < 3.0 && L >= 3.0) snd.play("dash", 1.2);
    R.dim = Math.max(0, Math.min(1, (L - 3.85) / 0.45));
    R.offX = R.offY = 0;
    const sh = save.set.calm ? 0 : L > 3 ? 1.1 : L > 0.5 && L < 1.7 ? 0.25 : 0;
    R.offX = (Math.random() - 0.5) * sh;
    R.offY = (Math.random() - 0.5) * sh;
    if (L > 4.35) {
      app.skip();
      return;
    }
  } else {
    R.dim = Math.max(0, R.dim - dt * 2);
    R.offX = R.offY = 0;
  }
  R.speed = R.hurt = 0;
  R.storm = 0;
  {
    const g = screen === "launch" ? town.gate : 0;
    R.haze = 1 + g * 1.6;
    R.amb = [0.42 + g * 0.26, 0.43 + g * 0.27, 0.46 + g * 0.29];
    R.snow = 0.1 + g * 0.9;
  }
  R.veil = false;
  town.render(
    R,
    t,
    dt,
    screen !== "launch" && screen !== "garage" && screen !== "result" && screen !== "hatch",
  );
  town.signs(R, uv);
  R.draw(t, dt, town.x, town.y);
  R.veil = true;
  R.haze = 0;
  app.overlay.draw(app, R, t, dt);
}
