import type { Game } from "../game/game";
import { tr } from "../i18n/i18n";
import type { Input } from "../platform/input";
import { keyName, directions, type Control } from "../platform/keys";
import { element } from "../ui/elements";
import type { Session } from "./session";

const TUT: {
  k: "stick" | "dash" | "r" | "b" | "l";
  t: string;
  d: string;
  ok: (g: Game) => boolean;
}[] = [
  { k: "stick", t: "この辺りをなぞって移動", d: "W A S D で移動", ok: (g) => g.used.move > 130 },
  {
    k: "dash",
    t: "ブースト:短く押すと緊急回避",
    d: "スペースを短く押して緊急回避",
    ok: (g) => g.used.dash > 0,
  },
  {
    k: "dash",
    t: "ブーストを押し続けて高速移動。炉が減る",
    d: "スペースを押し続けて高速移動。炉が減る",
    ok: (g) => g.used.hold > 0.5 || g.t > 60,
  },
  {
    k: "r",
    t: "右腕の小銃は、敵が近づくと自動で撃つ",
    d: "敵に照準を合わせて左クリック",
    ok: (g) => g.used.w[0] > 5,
  },
  { k: "b", t: "肩:誘導弾を撃つ", d: "敵を照準に入れて E で誘導弾", ok: (g) => g.used.w[2] > 0 },
  {
    k: "l",
    t: "左腕:近い敵へ踏み込んで斬る",
    d: "近い敵へ右クリックで踏み込み斬り",
    ok: (g) => g.used.w[1] > 0 || g.t > 75,
  },
];

const TIPS: Record<string, string> = {
  ram2: "砕氷車は列へ突っこむ。横か後ろから斬って、先に崩す",
  seen: "見られている。扇の外か、建物の陰へ",
  cold: "熱が尽きると、装甲が減っていく",
  thaw: "灯をつけると、凍った警備機も起きる",
  march: "列の前に敵がいるあいだは、みんな進めない",
  lit: "照らす機体を先に落とす。狙いが甘くなる",
  guard: "盾は正面の弾を防ぐ。横へ回るか、斬って崩す",
  rain: "赤い輪に砲弾が落ちる。撃った直後が、詰める隙",
  perch: "狙撃は屋根の上。撃つか、建物ごと崩す",
  zone: "赤い扇は砲台の見張る範囲。背中が弱い",
  kick: "崩れた敵にブーストでぶつかると、蹴り飛ばせる",
  juke: "ぎりぎりで避けると、炉が少し戻る",
  ram: "この砕氷車は熱源だけを狙う。横か後ろから斬って、ブレイクさせる",
  valve: "弁の輪に入り、そのまま待つと閉まる",
  pit: "赤い枠の床が抜け落ちる。枠の外へ",
  flare: "張りつくと排熱が来る。輪の外へ出るか、ブーストで抜ける",
  foefix: "敵が修理剤を使った。残りはない",
  mercy: "武器を使えば、とどめになる。撃たずに離れれば、見逃せる",
  plow: "走行中は硬い。建物の前へ突進を誘い、よける",
  jet: "背の輪から熱風が噴く。ブーストで抜けるか、輪の外へ",
  furnace: "むき出しの炉は、斬ると二倍近く効く",
  bait: "橙の熱槽のそばで待ち、白い輪が縮みきる前に離れる",
  gill: "排熱口は、蓋が開いて橙に光るあいだだけ効く",
  roll: "背が傾く。白く光る側へ走る",
  pulse: "後ろから熱波が来る。箱の北側に隠れるか、ブーストで抜ける",
  supply: "弾と修理剤を補給した",
  tank: "橙の帯を巻いた箱は熱槽。撃つと周りごと爆発する",
  burn: "炉が空になった。白い弧が半分戻るまで、ブーストできない",
  stun: "衝撃がたまり、ブレイクした。右の赤い弧が満ちると動けなくなる",
  fix: "装甲が減ってきた。リペアで戻せる(3回まで)",
  break: "敵がブレイクした。今なら損傷が1.6倍になる",
};

function tutorialKey(inp: Input, i: number, fallback: string) {
  const controlName = (key: Control) => keyName(inp.bind[key]);

  return (
    [
      directions.map(controlName).join(" ") + " で移動",
      `${controlName("dash")}を短く押して緊急回避`,
      `${controlName("dash")}を押し続けて高速移動。炉が減る`,
      fallback,
      `敵を照準に入れて ${controlName("back")} で誘導弾`,
      fallback,
    ][i] ?? fallback
  );
}

export class Tutorial {
  private readonly hint = element("#hint", HTMLElement);
  private key = "";
  private hintTime = 0;
  private tipTime = 0;
  private tip = "";

  constructor(private readonly pad: HTMLElement) {}

  private highlight(key?: string) {
    this.pad.querySelector(".call")?.classList.remove("call");
    if (key) this.pad.querySelector(`[data-k=${key}]`)?.classList.add("call");
  }

  hide() {
    this.key = "";
    this.hint.hidden = true;
    this.highlight();
  }

  update(app: Session, time: number) {
    if (app.paused) return;
    const { inp, save } = app;
    const g = app.screen === "play" ? app.game : null;
    const device = inp.touch ? "t" : inp.pad ? "p" : "k";
    let s = g && !g.result && app.mission.id === "m1" ? TUT[save.tut] : undefined;
    if (s && this.key !== s.k + save.tut + device) this.hintTime = time;
    if (s && g && s.ok(g) && time - this.hintTime > 2.2) {
      save.tut++;
      app.store();
      s = TUT[save.tut];
      this.hintTime = time;
    }
    if (g?.tip) {
      const k = g.tip;
      g.tip = "";
      if (TIPS[k] && !save.heard.includes("tip:" + k)) {
        save.heard.push("tip:" + k);
        app.store();
        this.tip = k;
        this.tipTime = time;
      }
    }
    if (this.tip && (!g || time - this.tipTime > 3.6)) this.tip = "";
    if (this.tip) {
      if (this.key !== this.tip) {
        this.key = this.tip;
        this.hint.hidden = false;
        this.hint.dataset["k"] = "tip";
        this.hint.classList.add("low");
        this.hint.textContent = tr(
          (this.tip === "fix"
            ? inp.touch
              ? "「リペア」を押す。"
              : inp.pad
                ? "Xを押す。"
                : keyName(inp.bind.fix) + "を押す。"
            : "") + TIPS[this.tip],
        );
        this.highlight(this.tip === "fix" && inp.touch ? "repair" : undefined);
      }
      return;
    }
    if (
      app.screen === "town" &&
      !save.heard.some((k) => !k.startsWith("tip:")) &&
      !app.dialogue.active
    ) {
      const k = "walk" + device;
      if (this.key !== k) {
        this.key = k;
        this.hint.hidden = false;
        this.hint.dataset["k"] = "walk";
        this.hint.textContent = tr(
          inp.touch
            ? "床や人を軽く叩くと、そこまで歩く"
            : inp.pad
              ? "左スティックで歩く。Aで話す"
              : directions.map((direction) => keyName(inp.bind[direction])).join(" ") +
                " で歩く。クリックした場所へも歩く",
        );
      }
      return;
    }
    const key = s ? s.k + save.tut + device : "";
    if (key === this.key) return;
    if (!s) {
      this.hide();
      return;
    }
    this.key = key;
    this.hint.hidden = false;
    let t = inp.touch
      ? s.t
      : inp.pad
        ? {
            stick: "左スティックで移動",
            dash: save.tut === 1 ? "Aを短く押して緊急回避" : "Aを押し続けて高速移動。炉が減る",
            r: "RTで撃つ。照準は近い敵へ合う",
            b: "RBで誘導弾",
            l: "近い敵へLTで踏み込み斬り",
          }[s.k]
        : tutorialKey(inp, save.tut, s.d);
    if (s.k === "r" && inp.touch && !save.set.auto) t = "右腕:押している間、撃ち続ける";
    this.hint.textContent = tr(t);
    this.hint.dataset["k"] = s.k;
    this.highlight(inp.touch ? s.k : undefined);
  }
}
