import { SPOT_NAME } from "../content/folk";
import { nearest } from "../core/geometry";
import { MX, MY, type Spot } from "../game/town";
import { tr, face } from "../i18n/i18n";
import { keyName } from "../platform/keys";
import type { Renderer } from "../render/gl";
import { element } from "../ui/elements";
import { scaled } from "../ui/hud";
import type { Session } from "./session";

const PIN: Record<string, [number, number, number, number, number]> = {
  right: [-15, 11, 25, -1, 0.1],
  left: [15, 11, 25, 1, 0.1],
  back: [-9, -6, 39, -1, -0.75],
  body: [3, 7, 29, 1, -0.55],
  legs: [9, 5, 8, 1, 0.85],
  gen: [0, -11, 27, -1, 0.85],
};

function pins(app: Session, R: Renderer) {
  const { hud, screen, ui } = app;
  if (screen !== "garage") return;
  const k = hud.k;
  const edge =
    R.w > 700 ? element(".garage", HTMLElement, ui).getBoundingClientRect().right + 34 : 0;
  ui.querySelectorAll<HTMLElement>("[data-pin]").forEach((e) => {
    const location = PIN[e.dataset["pin"] ?? ""];
    if (!location) return;
    const [a, b, c, dx, dy] = location,
      [x, y] = R.toScreen(MX + a, MY + b, c),
      u = Math.min(R.w, R.h) * 0.26,
      X = Math.max(edge, x + dx * u),
      Y = y + dy * u * 0.8;
    e.style.left = X / k + "px";
    e.style.top = Y / k + "px";
    e.style.setProperty("--a", Math.atan2(y - Y, x - X) + "rad");
    e.style.setProperty("--l", Math.max(0, Math.hypot(x - X, y - Y) - 6) / k + "px");
  });
}

export class TownOverlay {
  private air = 34;
  readonly tags: { x: number; y: number; w: number; s: Spot }[] = [];
  private target(app: Session) {
    const { town, save } = app;
    if (!app.dialogue.heard("guild")) return "guild";
    if (!save.done.length) return "mech";
    return (
      nearest(town, town.spots, (s) => s.id !== "mech" && !app.dialogue.heard(s.id))?.id ?? "mech"
    );
  }
  draw(app: Session, R: Renderer, t: number, dt: number) {
    const { town, save, inp, hud, hudEl, actEl, screen } = app;
    const ctx = hud.g;
    pins(app, R);
    const n = town.near;
    actEl.hidden = !(screen === "town" && n && !app.dialogue.active && inp.touch);
    if (n && actEl.dataset["k"] !== n.id + app.dialogue.heard(n.id)) {
      actEl.dataset["k"] = n.id + app.dialogue.heard(n.id);
      actEl.textContent = tr(
        n.id === "mech"
          ? "乗る"
          : n.id === "bench" && app.dialogue.heard("bench")
            ? "組む"
            : n.id === "board"
              ? "読む"
              : "話す",
      );
    }
    this.tags.length = 0;
    if (screen !== "town") return;
    const V = scaled(R, hud.k);
    const k = Math.min(devicePixelRatio || 1, 2),
      cw = Math.round(R.w * k),
      ch = Math.round(R.h * k);
    if (hudEl.width !== cw || hudEl.height !== ch) {
      hudEl.width = cw;
      hudEl.height = ch;
    }
    hud.clear();
    ctx.setTransform(k * hud.k, 0, 0, k * hud.k, 0, 0);

    if (app.dialogue.active) return;
    if (town.hidden(R.tilt)) {
      const [x, y] = V.toScreen(town.x, town.y, 7);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = "#f1f2f3";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, 7);
      ctx.stroke();
      ctx.fillStyle = "#f1f2f3";
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, 7);
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const s of town.spots) {
      const d = Math.hypot(s.tx - town.x, s.ty - town.y);
      const [x, y] = V.toScreen(
        s.tx,
        s.ty,
        s.h + (s.id === "mech" ? 0 : s.id === "agent" || s.id === "guild" ? 17 : 11),
      );
      if (x < -60 || y < -30 || x > V.w + 60 || y > V.h + 30) continue;
      const yy = y < 74 && x > V.w - 250 ? 80 : y,
        nw = !app.dialogue.heard(s.id),
        a = nw || d < 70 ? 1 : 0.6,
        me = s === n;
      ctx.globalAlpha = a;
      ctx.font = "700 14px " + face('"Zen Kaku Gothic New","Hiragino Sans",sans-serif');
      const tx = tr(
          SPOT_NAME[s.id] +
            (me && !inp.touch
              ? s.id === "mech"
                ? "  " + (inp.pad ? "A" : keyName(inp.bind.back)) + " 乗る"
                : s.id === "bench" && app.dialogue.heard("bench")
                  ? "  " + (inp.pad ? "A" : keyName(inp.bind.back)) + " 組む"
                  : "  " +
                    (inp.pad ? "A" : keyName(inp.bind.back)) +
                    (s.id === "board" ? " 読む" : " 話す")
              : ""),
        ),
        w = ctx.measureText(tx).width + 16;
      ctx.fillStyle = me ? "rgba(241,242,243,.94)" : "rgba(19,20,23,.72)";
      ctx.fillRect(x - w / 2, yy - 12, w, 24);
      this.tags.push({ x, y: yy, w, s });
      ctx.fillStyle = me ? "#131417" : "#f1f2f3";
      ctx.fillText(tx, x, yy + 1);
      if (nw) {
        ctx.fillStyle = "#d8301f";
        const q = Math.sin(t * 4) * 1.2;
        ctx.beginPath();
        ctx.arc(x + w / 2, yy - 12, 5 + q, 0, 7);
        ctx.fill();
      }
    }
    // 夜の放送。第五塔の声だけが、街まで届く
    {
      const o = this.air;
      this.air = (this.air + dt) % 88;
      if (save.done.length > 1 && this.air > 60) {
        if (o <= 60) app.snd.play("radio", 0.4);
        const u = this.air - 60,
          a = Math.min(1, u, (9 - u) / 1.5);
        if (a > 0) {
          ctx.globalAlpha = a * 0.85;
          ctx.font = "500 15px " + face('"Zen Kaku Gothic New",sans-serif');
          ctx.shadowColor = "#131417";
          ctx.shadowBlur = 8;
          ctx.fillStyle = "#d5d2ca";
          const Y = V.w > 820 ? Math.min(58, V.h * 0.16) : V.h * 0.16;
          ctx.fillText(tr("遠くの放送"), V.w / 2, Y - 22);
          ctx.font = "700 18px " + face('"Zen Kaku Gothic New",sans-serif');
          ctx.fillText(
            tr(
              save.done.includes("f3")
                ? u < 4.4
                  ? "第五塔シルベ、定時連絡。"
                  : "異常あり。きょうは、だれかが鍋をこがしました。"
                : save.flag.includes("mute")
                  ? u < 4.4
                    ? "……"
                    : "(今夜は、何も聞こえない)"
                  : u < 4.4
                    ? "……第五塔シルベ、定時連絡。"
                    : "異常なし。死者なし。",
            ),
            V.w / 2,
            Y,
          );
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        }
      }
    }
    // 用のある人が画面の外にいるときは、方角だけ示す
    const target = this.target(app);
    const g = town.spots.find((s) => s.id === target);
    if (g) {
      const [x0, y0] = V.toScreen(g.tx, g.ty, 6);
      if (x0 < 10 || y0 < 10 || x0 > V.w - 10 || y0 > V.h - 20) {
        const [wx, wy] = town.lead(g, t),
          [x, y] = V.toScreen(wx, wy, 0);
        {
          const cx = V.w / 2,
            cy = V.h / 2,
            a = Math.atan2(y - cy, x - cx),
            m = Math.min(
              (V.w / 2 - 34) / Math.abs(Math.cos(a) || 1e-3),
              (V.h / 2 - 84) / Math.abs(Math.sin(a) || 1e-3),
            ),
            ex = cx + Math.cos(a) * m,
            ey = cy + Math.sin(a) * m;
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = "#f1f2f3";
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(12, 0);
          ctx.lineTo(-6, 8);
          ctx.lineTo(-6, -8);
          ctx.fill();
          ctx.restore();
          ctx.font = "700 13px " + face('"Zen Kaku Gothic New",sans-serif');
          ctx.textAlign = ex < 80 ? "left" : ex > V.w - 80 ? "right" : "center";
          ctx.shadowColor = "#131417";
          ctx.shadowBlur = 6;
          ctx.fillText(tr(SPOT_NAME[g.id] ?? g.id), ex, ey + (Math.sin(a) > 0.3 ? -20 : 20));
          ctx.shadowBlur = 0;
          this.tags.push({ x: ex, y: ey + (Math.sin(a) > 0.3 ? -10 : 10), w: 84, s: g });
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}
