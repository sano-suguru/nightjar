import { itemAt } from "./core/collections";
// 画面の切り替え、保存、毎フレームの進行
import { tr, lang, missing, face } from "./i18n/i18n";
import { h, render as mount } from "preact";
import { DEFAULT_KEYS, keyName, directions, type Control } from "./platform/keys";
import type { Save, Settings } from "./save/types";
import { Menu, KeySettings, Help, Pause } from "./ui/screens/Settings";
import { Title } from "./ui/screens/Title";
import { Renderer } from "./render/gl";
import { World } from "./world/world";
import { Game } from "./game/game";
import { Hunt } from "./game/hunt";
import { Results, type Report } from "./ui/screens/Results";
import { Records, Ending, Trial, ConfirmLap } from "./ui/screens/Records";
import { Board, Brief } from "./ui/screens/Contracts";
import { Garage, Hatch } from "./ui/screens/Garage";
import { Hud, scaled } from "./ui/hud";
import { Input } from "./platform/input";
import { Sound } from "./platform/audio";
import { mech } from "./render/models";
import {
  weaponSlots,
  ALIAS,
  OP,
  PAINT,
  MISSIONS,
  RANGE,
  RECORDS,
  START,
  spec,
} from "./content/data";
import { atlas, builder, paint, shifted, OX, OY } from "./world/shaftmap";
import { Town, MX, MY } from "./game/town";
import type { Spot } from "./game/town";
import { Film } from "./ui/film";
import { earnedAchievements } from "./content/ach";
import type { AchCtx } from "./content/ach";
import { Scene } from "./ui/scenes";
import type { SceneId } from "./ui/scenes";
import { FOLK, SPOT_NAME } from "./content/folk";
import type { Say } from "./content/folk";
import type { Mission, Slot } from "./content/data";

import { TRIAL, contract, hasEnding } from "./game/missions/progress";
import { purchase } from "./game/equipment/purchase";
import { selectLanguage } from "./ui/language";
type Screen =
  | "title"
  | "film"
  | "town"
  | "launch"
  | "menu"
  | "hatch"
  | "keys"
  | "base"
  | "brief"
  | "garage"
  | "play"
  | "result"
  | "trial"
  | "ending"
  | "help"
  | "records";
/** 体験版。四つの依頼まで遊べる。保存は製品版へ引き継げる */
const DEMO = document.documentElement.hasAttribute("data-demo");
const KEY = DEMO ? "kaiiki-demo-1" : "kaiiki-save-1",
  knew = () => [...new Set([...save.past, ...save.done])],
  recs = () =>
    RECORDS.filter((x) => (x.need.match(/[a-z]\d/g) || []).every((q) => knew().includes(q))),
  $ = (s: string) => document.querySelector(s) as HTMLElement;
const fresh = (): Save => ({
  money: 0,
  own: Object.values(START),
  lo: { ...START },
  done: [],
  tut: 0,
  rank: {},
  read: 0,
  heard: [],
  wear: 0.35,
  lost: 0,
  flag: [],
  cond: [],
  best: {},
  paint: "bone",
  ach: [],
  past: [],
  lap: 1,
  set: {
    auto: true,
    calm: matchMedia("(prefers-reduced-motion:reduce)").matches,
    easy: false,
    mute: false,
    bgm: 8,
    sfx: 8,
    vibe: true,
    lite: false,
    keys: { ...DEFAULT_KEYS },
    lang: (navigator.language || "ja").startsWith("ja")
      ? "ja"
      : navigator.language.startsWith("zh")
        ? "zh"
        : "en",
  },
});
let save = fresh();
const load = (d: unknown) => {
  const s = d as Partial<Save> | null;
  if (s && Array.isArray(s.done) && Array.isArray(s.own) && s.lo) {
    const f = fresh();
    save = {
      money: Number(s.money) || 0,
      own: [...new Set([...f.own, ...s.own])],
      lo: { ...f.lo, ...s.lo },
      done: s.done,
      tut: s.tut ?? (s.done.length ? 99 : 0),
      rank: s.rank || {},
      read: s.read || 0,
      heard: s.heard || [],
      wear: s.wear ?? 0.3,
      lost: s.lost || 0,
      flag: s.flag || [],
      cond: s.cond || [],
      best: s.best || {},
      paint: s.paint || "bone",
      ach: s.ach || [],
      past: s.past || [],
      lap: s.lap || 1,
      set: { ...f.set, ...s.set, keys: { ...DEFAULT_KEYS, ...s.set?.keys } },
    };
  }
};
/** PC版の枠が渡す窓口。ブラウザ版では無い */
const desk = (
  window as unknown as {
    desk?: {
      save(t: string): void;
      load(): string | null;
      quit(): void;
      achieve?(id: string): void;
      full(): void;
      isFull(): boolean;
    };
  }
).desk;
const store = () => {
  const t = JSON.stringify(save);
  desk?.save(t);
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* 保存できない環境では、この場限りで遊ぶ */
  }
};

const ui = $("#ui"),
  hudEl = $("#hud") as HTMLCanvasElement,
  view = $("#gl") as HTMLCanvasElement,
  pad = $("#pad");
const snd = new Sound(),
  inp = new Input(hudEl),
  hud = new Hud(hudEl),
  town = new Town(snd),
  sayEl = $("#say"),
  actEl = $("#act") as HTMLButtonElement,
  quick = $("#quick");
let film: Film | null = null,
  scene: Scene | null = null,
  wantScene: SceneId | null = null,
  afterFilm: (() => void) | null = null,
  set3: "shaft" | "town" = "shaft",
  talk: { lines: Say[]; i: number; onFinish: () => void } | null = null,
  swept = 0;
/** 街が見えている画面 */
const IN_TOWN: Screen[] = [
  "town",
  "launch",
  "menu",
  "hatch",
  "keys",
  "base",
  "brief",
  "garage",
  "result",
  "trial",
  "records",
  "help",
];
let A: ReturnType<typeof atlas>,
  R: Renderer,
  game: Game | null = null,
  screen: Screen = "title",
  mission: Mission = MISSIONS[0],
  slot: Slot = "right",
  paused = false,
  stage: World,
  last: Report | null = null,
  back: Screen = "title";

const payOf = (mission: Mission) => contract(mission, save).pay;
const total = () => Object.values(save.best).reduce((a, b) => a + b, 0),
  coat = () => (PAINT.find((p) => p.id === save.paint && p.need <= total()) || PAINT[0]).c;

function show(s: Screen) {
  screen = s;
  paused = false;
  inp.active = s === "play" || s === "town";
  const tw = IN_TOWN.includes(s) && !(s === "help" && back === "title");
  if (s !== "play") place(s === "title" || s === "film" || !tw ? "shaft" : "town");
  if (talk) hush();
  if (scene) R.veil = true;
  scene = null;
  mount(null, $("#film"));
  if (s === "film") {
    if (wantScene) {
      film = null;
      scene = new Scene($("#film"), snd, spec(save.lo), wantScene, coat(), save.flag);
      wantScene = null;
      gone = true;
      world(scene.world);
    } else film = new Film($("#film"), snd, spec(save.lo));
  } else {
    film = null;
    $("#film").style.background = "";
  }
  if (s === "town") {
    town.halt();
    arrive();
  }
  if (s !== "play") {
    snd.music(
      s === "film" && scene && scene.id.length > 2
        ? "field"
        : s === "title" || s === "film" || s === "ending"
          ? "title"
          : "town",
    );
    snd.ambience(tw ? "town" : "wind");
  }
  inp.clear();
  document.body.dataset["s"] = s;
  hudEl.style.pointerEvents = s === "play" || s === "town" ? "auto" : "none";
  if (s !== "play") {
    hud.clear();
    snd.boost(0);
    snd.level = 0;
  }
  render();
  const f = ui.querySelector<HTMLElement>("h1,h2");
  if (f && s !== "title") {
    f.tabIndex = -1;
    f.focus({ preventScroll: true });
  }
  ui.scrollTop = 0;
}
/** 背景の置き換え */
function place(k: "shaft" | "town") {
  if (k === "town") {
    town.lost = save.lost;
    town.flags = save.flag;
    town.paint = coat();
    town.build(save.done, save.lo);
  }
  if (set3 === k && !gone) return;
  set3 = k;
  gone = false;
  if (k === "town") {
    R.setGround(town.ground, town.W, town.H, town.scar);
    town.far(R);
    R.zoom = 0;
  } else {
    world(stage);
    R.zoom = 0;
  }
}
let gone = true;
const heard = (id: string) => {
  const t = town.talk(id);
  return !t || save.heard.includes(id + ":" + t.need);
};
function arrive() {
  quick.querySelector("[data-act=base]")!.classList.toggle("new", !heard("guild"));
}
/** 体験版で遊べる任務を、すべて終えたか */
const fin = () => DEMO && TRIAL.every((x) => save.done.includes(x));
function hush() {
  talk = null;
  sayEl.hidden = true;
}
function line() {
  const t = talk!;
  if (t.i >= t.lines.length) {
    const f = t.onFinish;
    hush();
    f();
    return;
  }
  const [w, x] = itemAt(t.lines, t.i);
  mount([h("b", null, tr(w)), h("p", null, tr(x))], sayEl);
  sayEl.hidden = false;
  snd.play("radio");
}
function speak(lines: Say[], then: () => void = () => {}) {
  talk = { lines, i: 0, onFinish: then };
  line();
}
/** 体験版では、受けられない依頼の話をしない */
const CUT: Record<string, Say[]> = {
  "ctrl:m1m2": [["ツグミ", "組合から、人探しの依頼。三人、戻ってないって。"]],
  "ctrl:n1": [
    [
      "ツグミ",
      "ハツさん、食堂で働きはじめたよ。声、かけてあげて。私は、まだかけてない。人見知りで。",
    ],
    ["ツグミ", "記録番さんが、第三塔のことで頼みがあるって。撃たない仕事だって。"],
  ],
  "meal:m1m2": [
    [
      "食堂のトキ",
      "麺は一日二十杯。汁だけなら三十。機体に乗る人は、汁だけにしときな。揺れるだろう。",
    ],
  ],
};
function use(s: Spot) {
  if (screen !== "town" || talk) return;
  if (s.id === "mech") {
    show("hatch");
    return;
  }
  const t = town.talk(s.id),
    key = t ? s.id + ":" + t.need : "",
    done = heard(s.id),
    then = () => {
      if (s.id === "guild") show("base");
      if (s.id === "bench") {
        back = "town";
        show("garage");
      }
      if (s.id === "arch") show("records");
      arrive();
    };
  if (!t || (done && (s.id === "guild" || s.id === "bench" || s.id === "arch"))) {
    then();
    return;
  }
  if (!done) {
    save.heard.push(key);
    store();
  }
  sayEl.classList.toggle("up", s.id === "board");
  speak((DEMO && CUT[key]) || t.lines, then);
}
function updateSettings(changes: Partial<Settings>) {
  Object.assign(save.set, changes);
  applySet();
  store();
  if (changes.mute !== undefined) snd.mute(changes.mute);
  if (changes.sfx !== undefined) snd.play("rifle");
  if (game) {
    game.autoFire = save.set.auto;
    game.calm = save.set.calm;
  }
  render();
}

let pick = "";
function render() {
  const m = mission;
  const prefs = {
    settings: save.set,
    touch: inp.touch,
    pad: inp.pad,
    body: save.lo.body,
    onChange: updateSettings,
  };
  const quit = desk ? ACT.quit : undefined;
  if (screen === "play")
    mount(
      paused
        ? h(Pause, {
            ...prefs,
            objective: game?.objText ?? "",
            lost,
            resume: ACT.resume,
            retry: ACT.retry,
            abort: ACT.abort,
          })
        : null,
      ui,
    );
  if (screen === "title")
    mount(
      h(Title, {
        demo: DEMO,
        continued: save.done.length > 0,
        language: save.set.lang,
        changeLanguage: (lang) => updateSettings({ lang }),
        start: ACT.film,
        resume: ACT.town,
        wipe: ACT.wipe,
        help: ACT.help,
        quit,
      }),
      ui,
    );
  if (screen === "help") mount(h(Help, { ...prefs, back: ACT.back }), ui);
  if (screen === "menu")
    mount(
      h(Menu, {
        ...prefs,
        town: ACT.town,
        records: ACT.records,
        help: ACT.help,
        keys: ACT.keys,
        title: ACT.title,
        quit,
        fullscreen: desk
          ? desk.isFull()
          : document.fullscreenEnabled
            ? !!document.fullscreenElement
            : null,
        toggleFullscreen: ACT.full,
      }),
      ui,
    );
  if (screen === "keys")
    mount(
      h(KeySettings, {
        bind: inp.bind,
        back: ACT.menu,
        change: (keys) => {
          updateSettings({ keys });
          snd.play("ok");
        },
      }),
      ui,
    );
  if (screen === "film" || screen === "launch")
    mount(h("div", { class: "skip" }, h("button", { onClick: ACT.skip }, tr("飛ばす"))), ui);
  if (screen === "town") mount(null, ui);
  if (screen === "hatch")
    mount(
      h(Hatch, {
        wear: save.wear,
        paint: save.paint,
        total: total(),
        cleared: hasEnding(save.done),
        base: ACT.base,
        again: ACT.again,
        range: ACT.range,
        garage: ACT.garage,
        town: ACT.town,
        onPaint: ACT.paint,
      }),
      ui,
    );
  if (screen === "base")
    mount(
      h(Board, {
        save,
        demo: DEMO,
        complete: fin(),
        unread: recs().length - save.read,
        brief: ACT.brief,
        trial: ACT.trial,
        garage: ACT.garage,
        records: ACT.records,
        town: ACT.town,
      }),
      ui,
    );
  if (screen === "records") {
    const items = recs();
    mount(
      h(Records, {
        items,
        read: save.read,
        spared: save.flag.includes("spare"),
        achievements: save.ach,
        done: knew(),
        replay: ACT.replay,
        town: ACT.town,
      }),
      ui,
    );
    save.read = items.length;
    store();
    award();
  }
  if (screen === "brief")
    mount(
      h(Brief, {
        mission: m,
        save,
        condition: ACT.condition,
        sortie: ACT.sortie,
        garage: ACT.garage,
        back: ACT.base,
      }),
      ui,
    );
  if (screen === "garage")
    mount(
      h(Garage, {
        save,
        slot,
        pick,
        brief: back === "brief",
        onSlot: ACT.slot,
        onPick: ACT.pick,
        equip: ACT.equip,
        buy: ACT.buy,
        range: ACT.range,
        town: ACT.town,
        back: ACT.tobrief,
      }),
      ui,
    );
  if (screen === "trial") mount(h(Trial, { town: ACT.town, title: ACT.title, quit }), ui);
  if (screen === "result" && last)
    mount(
      h(Results, {
        report: last,
        mission: m,
        easy: save.set.easy,
        complete: fin(),
        checkpoint: m.id === "f1" && Hunt.from > 1,
        difficulty: (easy) => updateSettings({ easy }),
        garage: ACT.garage,
        base: ACT.base,
        town: ACT.town,
        trial: ACT.trial,
        retry: ACT.retry,
        ending: ACT.ending,
      }),
      ui,
    );
  if (screen === "ending")
    mount(
      h(Ending, {
        id: m.id,
        done: save.done,
        flags: save.flag,
        lap: save.lap,
        town: ACT.town,
        again: ACT.again,
        replay: ACT.ending,
      }),
      ui,
    );
}
const applySet = () => {
  if (lang !== save.set.lang) {
    selectLanguage(save.set.lang);
    hintKey = "";
    delete actEl.dataset["k"];
  }
  inp.bind = { ...DEFAULT_KEYS, ...save.set.keys };
  inp.vibe = save.set.vibe;
  if (R) {
    R.lite = save.set.lite;
    R.quality = save.set.lite ? 0.6 : inp.touch ? 0.85 : 1;
  }
  snd.volume(save.set.bgm / 10, save.set.sfx / 10);
};

function sortie() {
  gone = true;
  hush();
  snd.ambience(mission.map === "mill" ? "town" : "wind");
  snd.music("field");
  game = new Game(
    mission,
    mission.type === "range" && pick ? { ...save.lo, [slot]: pick } : { ...save.lo },
    snd,
    inp,
    save.flag,
    contract(mission, save).conditions,
    coat(),
  );
  game.autoFire = save.set.auto;
  if (mission.map === "mill") R.snow = 0;
  game.calm = save.set.calm;
  game.easy = save.set.easy;
  world(game.w);
  game.uv = A.uv;
  R.camX = game.p.x;
  R.camY = game.p.y;
  R.hurt = 0;
  R.snow = 1;
  const s = game.spec;
  for (const [i, k] of weaponSlots) {
    pad.querySelector(`[data-k=${k}] b`)!.textContent = tr(s.wp[i].short);
  }
  show("play");
  const pl = $("#place");
  mount(
    [
      h("i", null, tr(OP[mission.id] ?? "")),
      tr(mission.place),
      h("small", null, ALIAS[mission.id]),
    ],
    pl,
  );
  pl.classList.remove("on");
  /* 再描画を確定し、地名のアニメーションを再開する */ pl.getBoundingClientRect();
  pl.classList.add("on");
  mode();
}
// 最初の出撃だけ、操作を一つずつ案内する。できたら次へ進み、済んだ案内は二度と出さない
const TUT: { k: string; t: string; d: string; ok: (g: Game) => boolean }[] = [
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
const hint = $("#hint");
let hintKey = "",
  hintT = 0,
  tipT = 0,
  tipNow = "";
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
/** キーを変えた時は、説明の文字も変わる */
const tutKey = (i: number, fallback: string) => {
  const n = (k: Control) => keyName(inp.bind[k]);
  return (
    [
      directions.map(n).join(" ") + " で移動",
      `${n("dash")}を短く押して緊急回避`,
      `${n("dash")}を押し続けて高速移動。炉が減る`,
      fallback,
      `敵を照準に入れて ${n("back")} で誘導弾`,
      fallback,
    ][i] ?? fallback
  );
};
const via = () => (inp.touch ? "t" : inp.pad ? "p" : "k");
function guide(g: Game | null) {
  let s = g && !paused && !g.result && mission.id === "m1" ? TUT[save.tut] : undefined;
  if (s && hintKey !== s.k + save.tut + via()) hintT = T;
  while (s && g && s.ok(g) && T - hintT > 2.2) {
    save.tut++;
    store();
    s = TUT[save.tut];
    hintT = T;
    if (hintKey) break;
  }
  if (g?.tip) {
    const k = g.tip;
    g.tip = "";
    if (TIPS[k] && !save.heard.includes("tip:" + k)) {
      save.heard.push("tip:" + k);
      store();
      tipNow = k;
      tipT = T;
    }
  }
  if (tipNow && (!g || T - tipT > 3.6)) tipNow = "";
  if (tipNow) {
    if (hintKey !== tipNow) {
      hintKey = tipNow;
      hint.hidden = false;
      hint.dataset["k"] = "tip";
      hint.classList.add("low");
      hint.textContent = tr(
        (tipNow === "fix"
          ? inp.touch
            ? "「リペア」を押す。"
            : inp.pad
              ? "Xを押す。"
              : keyName(inp.bind.fix) + "を押す。"
          : "") + TIPS[tipNow],
      );
      if (tipNow === "fix" && inp.touch)
        setTimeout(() => pad.querySelector("[data-k=repair]")?.classList.add("call"), 0);
      pad.querySelectorAll(".call").forEach((e) => e.classList.remove("call"));
    }
    return;
  }
  if (screen === "town" && !save.heard.some((k) => !k.startsWith("tip:")) && !talk) {
    const k = "walk" + via();
    if (hintKey !== k) {
      hintKey = k;
      hint.hidden = false;
      hint.dataset["k"] = "walk";
      hint.textContent = tr(
        inp.touch
          ? "床や人を軽く叩くと、そこまで歩く"
          : inp.pad
            ? "左スティックで歩く。Aで話す"
            : directions.map((k) => keyName(inp.bind[k])).join(" ") +
              " で歩く。クリックした場所へも歩く",
      );
    }
    return;
  }
  const key = s ? s.k + save.tut + via() : "";
  if (key === hintKey) return;
  hintKey = key;
  hint.hidden = !s;
  pad.querySelectorAll(".call").forEach((e) => e.classList.remove("call"));
  if (!s) return;
  let t = inp.touch
    ? s.t
    : inp.pad
      ? (
          {
            stick: "左スティックで移動",
            dash: save.tut === 1 ? "Aを短く押して緊急回避" : "Aを押し続けて高速移動。炉が減る",
            r: "RTで撃つ。照準は近い敵へ合う",
            b: "RBで誘導弾",
            l: "近い敵へLTで踏み込み斬り",
          } as Record<string, string>
        )[s.k]
      : tutKey(save.tut, s.d);
  if (s.k === "r" && inp.touch && !save.set.auto) t = "右腕:押している間、撃ち続ける";
  hint.textContent = tr(t ?? s.d);
  hint.dataset["k"] = s.k;
  if (inp.touch) pad.querySelector(`[data-k=${s.k}]`)?.classList.add("call");
}
function insets() {
  const c = getComputedStyle($("#safe"));
  hud.ins = {
    t: parseFloat(c.paddingTop) || 0,
    r: parseFloat(c.paddingRight) || 0,
    b: parseFloat(c.paddingBottom) || 0,
    l: parseFloat(c.paddingLeft) || 0,
  };
}
addEventListener("resize", () => {
  insets();
  inp.clear();
});
// 端末を回したら、持ち替える間は止めておく
matchMedia("(orientation:portrait)").addEventListener("change", () => {
  insets();
  if (inp.touch) pause(true);
});
let lost = false,
  lostT = 0;
function finish() {
  if (mission.type === "range") {
    leave();
    back = "town";
    show("garage");
    return;
  }
  const g = game!,
    res = g.result!,
    first = !save.done.includes(mission.id),
    pay = Math.round(payOf(mission) * (res.share ?? 1)),
    cb = Math.round((contract(mission, save).bonus - 1) * 100);
  {
    const odd = g.alt ? Math.round(g.alt.alarms * 16 + (1 - (res.share ?? 1)) * 60) : 0,
      pt =
        100 -
        odd -
        (res.dmg / g.p.max) * 45 -
        Math.max(0, res.time / mission.par - 1) * 60 -
        (3 - g.p.kits) * 5,
      why = `${odd ? (g.alt!.kind === "sneak" ? "見つかった" : "はぐれた人") + ` -${odd} / ` : ""}被弾 -${Math.round((res.dmg / g.p.max) * 45)} / 時間 -${Math.round(Math.max(0, res.time / mission.par - 1) * 60)} / 修理剤 -${(3 - g.p.kits) * 5}。`,
      next = [
        `評価点 ${Math.round(pt)}`,
        ...(pt >= 78 ? [] : [`${pt >= 58 ? "Sは78" : pt >= 34 ? "Aは58" : "Bは34"}点から`]),
      ],
      rank = pt >= 78 ? "S" : pt >= 58 ? "A" : pt >= 34 ? "B" : "C";
    last = {
      res,
      pay,
      ammo: res.ammo,
      fix: Math.round(res.dmg * 1.4),
      first,
      rank,
      why,
      next,
      log: g.log,
    };
    const previous = save.rank[mission.id];
    if (res.win && (!previous || "SABC".indexOf(rank) < "SABC".indexOf(previous)))
      save.rank[mission.id] = rank;
    save.wear = Math.min(0.95, 0.12 + (res.dmg / g.p.max) * 0.55 + (res.win ? 0 : 0.3));
  }
  if (res.win) {
    save.money += Math.max(0, Math.round(pay - last.ammo - last.fix));
    save.lost = 0;
    town.lost = 0;
    if (cb > (save.best[mission.id] || 0)) save.best[mission.id] = cb;
    if (res.flag) {
      const S =
        [
          ["spare", "kill"],
          ["mute", "voice"],
          ["whole", "part"],
        ].find((s) => s.includes(res.flag!)) || [];
      save.flag = save.flag.filter((f) => !S.includes(f));
      save.flag.push(res.flag);
    }
    if (first) save.done.push(mission.id);
    store();
    snd.play("ok");
  } else {
    const sc = Math.min(first ? mission.pay * 0.3 : 4000, res.kills * 900);
    last.pay = Math.round(sc);
    save.money += last.pay;
    save.lost++;
    town.lost = save.lost;
    save.heard = save.heard.filter((k) => !/:x\d/.test(k));
    store();
  }
  const run = {
    id: mission.id,
    win: res.win,
    dmg: res.dmg,
    time: res.time,
    kits: g.p.kits,
    press: g.pressed,
    easy: save.set.easy,
    clean: g.alt ? g.alt.alarms + g.alt.lost === 0 : false,
  };
  leave();
  show("result");
  award(run);
}
function leave() {
  game = null;
  R.hurt = R.speed = 0;
  gone = true;
  town.x = MX + 34;
  town.y = MY + 46;
  town.repair(save.wear);
}
function world(w: World) {
  R.setGround(w.ground, w.W, w.H, w.scar);
  R.far.n = 0;
  w.far(R);
}
function pause(v: boolean) {
  if (screen !== "play" || !game || game.result) return;
  paused = v;
  inp.clear();
  inp.active = !v;
  snd.pause(v);
  hudEl.style.pointerEvents = v ? "none" : "auto";
  document.body.classList.toggle("paused", v);
  render();
}
function mode() {
  document.body.classList.toggle("touch", inp.touch);
  if (screen === "help" || screen === "menu" || (screen === "play" && paused)) render();
}

const ACT = {
  keys: () => show("keys"),
  quit: () => desk?.quit(),
  full: () => {
    if (desk) {
      desk.full();
      setTimeout(() => {
        if (screen === "menu") render();
      }, 500);
      return;
    }
    (document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    ).catch(() => {});
    setTimeout(() => {
      if (screen === "menu") render();
    }, 400);
  },
  ending: () => {
    if (mission.id === "f1" || mission.id === "f2" || mission.id === "f3")
      play(mission.id, () => show("ending"));
    else show("ending");
  },
  replay: (id: SceneId | "open") => {
    if (id === "open") {
      afterFilm = null;
      show("film");
    } else play(id, () => show("records"));
  },
  town: () => show("town"),
  film: () => show("film"),
  menu: () => show("menu"),
  skip: () => skip(),
  range: () => {
    back = "town";
    mission = RANGE;
    sortie();
  },
  use: () => {
    if (talk) {
      talk.i++;
      line();
    } else if (town.near) use(town.near);
  },
  base: () => show("base"),
  records: () => show("records"),
  title: () => show("title"),
  help: () => {
    back = screen;
    show("help");
  },
  back: () => show(back === "help" ? "title" : back),
  trial: () => show("trial"),
  again: () => {
    show("town");
    mount(h(ConfirmLap, { start: ACT.lap, cancel: ACT.town }), ui);
    inp.active = false;
  },
  lap: () => {
    save.past = knew();
    save.lap++;
    save.done = ["z2"];
    save.flag = [];
    save.heard = save.heard.filter((k) => k.startsWith("tip:") && !k.startsWith("tip:film-"));
    save.lost = 0;
    save.wear = 0.3;
    Hunt.from = 1;
    store();
    town.x = MX + 34;
    town.y = MY + 46;
    gone = true;
    award();
    show("town");
  },
  wipe: () => {
    const s = save.set;
    save = fresh();
    save.set = s;
    applySet();
    store();
    town.x = MX + 34;
    town.y = MY + 46;
    show("film");
  },
  brief: (selected: Mission) => {
    mission = selected;
    show("brief");
  },
  condition: (id: string, checked: boolean) => {
    save.cond = save.cond.filter((c) => c !== id);
    if (checked) save.cond.push(id);
    store();
    render();
  },
  tobrief: () => show("brief"),
  garage: () => {
    back = screen === "brief" ? "brief" : "town";
    show("garage");
  },
  pick: (id: string) => {
    pick = id;
    render();
  },
  slot: (id: Slot) => {
    slot = id;
    pick = "";
    render();
  },
  equip: (id: string) => {
    const was = { ...save.lo };
    save.lo[slot] = id;
    town.swap(slot, was, save.lo);
    store();
    render();
  },
  buy: (id: string) => {
    const was = { ...save.lo };
    if (!purchase(save, slot, id)) return;
    town.swap(slot, was, save.lo);
    store();
    snd.play("ok");
    render();
  },
  paint: (id: string) => {
    save.paint = id;
    store();
    town.paint = coat();
    snd.play("hydro");
    render();
  },
  sortie: () => {
    Hunt.from = 1;
    show("launch");
    town.launch = 0.001;
    town.gate = 0;
  },
  retry: () => {
    snd.pause(false);
    document.body.classList.remove("paused");
    const s = spec(save.lo);
    if (s.weight > s.load) {
      show("brief");
      return;
    }
    sortie();
  },
  resume: () => pause(false),
  abort: () => {
    pause(false);
    const r = mission.type === "range";
    leave();
    if (r) {
      back = "town";
      show("garage");
    } else show("town");
  },
};
ui.addEventListener(
  "click",
  (e) => {
    if (e.target instanceof Element && e.target.closest("button")) {
      snd.unlock();
      snd.play("ui");
    }
  },
  true,
);
// コントローラーでの画面操作。向いた方向で一番近いものへ移る
const items = () =>
  [...ui.querySelectorAll<HTMLElement>("button:not(:disabled),input,summary")].filter(
    (e) => e.offsetParent,
  );
inp.onNav = (x, y) => {
  const l = items(),
    c = document.activeElement as HTMLElement;
  if (!l[0]) return;
  if (!l.includes(c)) {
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
    snd.play("ui");
  }
  if (y) {
    const s = ui.querySelector<HTMLElement>(".scroll");
    if (s && !s.contains(best)) s.scrollBy({ top: y * 90 });
  }
};
inp.onOk = () => {
  snd.unlock();
  if (screen === "film" || screen === "launch") {
    skip();
    return;
  }
  const c = document.activeElement as HTMLElement,
    l = items();
  (l.includes(c)
    ? c
    : l.find((e) => e.classList.contains("go") || e.classList.contains("red")) || l[0]
  )?.click();
};
addEventListener("keydown", (e) => {
  const y = { PageDown: 1, PageUp: -1, ArrowDown: 0.25, ArrowUp: -0.25 }[e.code],
    s = ui.querySelector<HTMLElement>(".scroll") || ui.querySelector<HTMLElement>(".sheet");
  if (y && s && !inp.active && !(e.target as HTMLElement).matches?.("input")) {
    s.scrollBy({ top: s.clientHeight * 0.8 * y });
    e.preventDefault();
  }
});
inp.onBack = () => {
  dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", cancelable: true }));
};
addEventListener("pointerdown", () => snd.unlock(), true);
addEventListener("keydown", () => snd.unlock(), true);
actEl.addEventListener("click", () => {
  snd.unlock();
  ACT.use();
});
sayEl.addEventListener("click", () => ACT.use());
quick.addEventListener("click", (e) => {
  const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-act]") : null;
  if (!b || screen !== "town") return;
  snd.unlock();
  snd.play("ui");
  const action = b.dataset["act"];
  if (action === "base" || action === "garage" || action === "menu") ACT[action]();
});
inp.onUse = () => {
  if (screen === "town") ACT.use();
};
inp.onTap = (x, y) => {
  if (screen !== "town") return;
  if (talk) {
    ACT.use();
    return;
  }
  const kx = x / hud.k,
    ky = y / hud.k,
    l = tags.find((q) => Math.abs(kx - q.x) < q.w / 2 + 8 && Math.abs(ky - q.y) < 22);
  if (l) {
    if (l.s === town.near) town.onUse(l.s);
    else town.walk(l.s);
    return;
  }
  town.tap(R, x, y);
};
town.onUse = use;
/** 映像を飛ばす */
/** 新しく満たした実績を記録し、順に知らせる */
const toastEl = $("#toast");
let toasts: string[] = [],
  toastOn = false;
function nextToast() {
  if (["film", "launch", "ending"].includes(screen) && toasts.length) {
    toastOn = true;
    toastEl.hidden = true;
    setTimeout(nextToast, 900);
    return;
  }
  const n = toasts.shift();
  toastOn = !!n;
  toastEl.hidden = !n;
  if (!n) return;
  mount([h("small", null, tr("実績")), h("b", null, tr(n))], toastEl);
  snd.play("ok");
  setTimeout(() => {
    toastEl.hidden = true;
    setTimeout(nextToast, 350);
  }, 3400);
}
function award(run?: AchCtx["run"]) {
  const c: AchCtx = {
    done: knew(),
    flag: save.flag,
    rank: save.rank,
    best: save.best,
    total: total(),
    read: save.read,
    recs: RECORDS.length,
    heard: save.heard,
    ...(run && { run }),
  };
  const earned = earnedAchievements(c, save.ach);
  if (!earned.length) return;
  for (const a of earned) {
    save.ach.push(a.id);
    desk?.achieve?.(a.id);
    toasts.push(a.name);
  }
  store();
  if (!toastOn) nextToast();
}
/** 途中や結末の映像を流し、終わったら then へ進む */
function play(id: SceneId, then: () => void) {
  wantScene = id;
  afterFilm = then;
  show("film");
}
const FIRST: Record<string, SceneId> = { m4: "azuma", m5: "owl" };
function skip() {
  if (screen === "film" && scene) {
    const f = afterFilm;
    scene = null;
    R.veil = true;
    afterFilm = null;
    mount(null, $("#film"));
    $("#film").style.background = "";
    if (f) f();
    else show("town");
  } else if (screen === "film") {
    film = null;
    mission = MISSIONS[0];
    mount(null, $("#film"));
    if (save.done.length) show("town");
    else sortie();
  } else if (screen === "launch") {
    town.launch = 0;
    town.gate = 0;
    const c = FIRST[mission.id];
    if (c && !save.done.includes(mission.id) && !save.heard.includes("tip:film-" + c)) {
      save.heard.push("tip:film-" + c);
      store();
      play(c, sortie);
    } else sortie();
  }
}
addEventListener("keydown", (e) => {
  if (
    (screen === "film" || screen === "launch") &&
    (e.code === "Escape" || e.code === "Enter" || e.code === "Space") &&
    !e.repeat &&
    !(e.target instanceof HTMLButtonElement)
  ) {
    e.preventDefault();
    skip();
  }
});
$("#pause").addEventListener("click", () => pause(true));
for (const b of pad.querySelectorAll<HTMLElement>("[data-k]")) {
  const k = b.dataset["k"];
  if (k === "r" || k === "l" || k === "b" || k === "dash" || k === "repair") inp.bindButton(b, k);
}
inp.onPause = () => {
  if (screen === "town") {
    if (talk) hush();
    else show("menu");
  } else pause(true);
};
inp.onMute = () => {
  save.set.mute = !save.set.mute;
  snd.mute(save.set.mute);
  store();
};
inp.onMode = mode;
addEventListener("keydown", (e) => {
  if (
    e.code === "Escape" &&
    !e.defaultPrevented &&
    ["base", "brief", "garage", "records", "help", "menu", "hatch", "keys"].includes(screen)
  ) {
    e.preventDefault();
    if (screen === "help") ACT.back();
    else if (screen === "keys") ACT.menu();
    else if (screen === "garage" && back === "brief") ACT.tobrief();
    else show(screen === "brief" ? "base" : "town");
    return;
  }
  if (paused && !e.defaultPrevented && (e.code === "Escape" || e.code === "KeyP")) {
    e.preventDefault();
    pause(false);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (screen === "play") pause(true);
    else snd.pause(true);
  } else if (!paused) snd.pause(false);
});

// 拠点と表題の背景に立つ自機
let sx = 0,
  sy = 0;
function stageView(t: number, dt: number) {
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
  const zz = f(R.zoom, z);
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
  paint(o, A.uv);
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
  sx = x;
  sy = y;
}
/** 街の中。画面ごとに見る場所を変える */
function townView(t: number, dt: number) {
  const W = R.w,
    H = R.h,
    wide = W > 820 || (W > H && W > 560),
    q = 1 - Math.exp(-dt * (screen === "launch" ? 2.2 : 5)),
    walk = screen === "town",
    u = Math.min(W, H);
  if (walk && !talk) town.step(dt, inp);
  else town.halt();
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
    if (talk && town.near) {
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
      skip();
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
  town.signs(R, A.uv);
  R.draw(t, dt, town.x, town.y);
  R.veil = true;
  R.haze = 0;
  labels(t);
  pins();
}
/** 機体の部位の札。画面の機体に重ねて、直接選べる */
const PIN: Record<string, [number, number, number, number, number]> = {
  right: [-15, 11, 25, -1, 0.1],
  left: [15, 11, 25, 1, 0.1],
  back: [-9, -6, 39, -1, -0.75],
  body: [3, 7, 29, 1, -0.55],
  legs: [9, 5, 8, 1, 0.85],
  gen: [0, -11, 27, -1, 0.85],
};
function pins() {
  if (screen !== "garage") return;
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--ui")) || 1;
  ui.querySelectorAll<HTMLElement>("[data-pin]").forEach((e) => {
    const location = PIN[e.dataset["pin"] ?? ""];
    if (!location) return;
    const [a, b, c, sx, sy] = location,
      [x, y] = R.toScreen(MX + a, MY + b, c),
      u = Math.min(R.w, R.h) * 0.26,
      L = R.w > 700 ? ui.querySelector(".garage")!.getBoundingClientRect().right + 34 : 0,
      X = Math.max(L, x + sx * u),
      Y = y + sy * u * 0.8;
    e.style.left = X / k + "px";
    e.style.top = Y / k + "px";
    e.style.setProperty("--a", Math.atan2(y - Y, x - X) + "rad");
    e.style.setProperty("--l", Math.max(0, Math.hypot(x - X, y - Y) - 6) / k + "px");
  });
}
let air = 34;
const h2 = hudEl.getContext("2d")!;
let tags: { x: number; y: number; w: number; s: (typeof town.spots)[number] }[] = [];
/** いま用のある相手。新しい話を持つ人がいなければ、機体 */
const aim2 = () => {
  if (!heard("guild")) return "guild";
  const l = save.done.length
    ? town.spots
        .filter((s) => s.id !== "mech" && !heard(s.id))
        .sort(
          (a, b) => Math.hypot(a.x - town.x, a.y - town.y) - Math.hypot(b.x - town.x, b.y - town.y),
        )
    : [];
  return l[0]?.id || "mech";
};
/** 人の名前と、話しかけるための合図 */
function labels(t: number) {
  const V = scaled(R, hud.k);
  const n = town.near;
  actEl.hidden = !(screen === "town" && n && !talk && inp.touch);
  if (n && actEl.dataset["k"] !== n.id + heard(n.id)) {
    actEl.dataset["k"] = n.id + heard(n.id);
    actEl.textContent = tr(
      n.id === "mech"
        ? "乗る"
        : n.id === "bench" && heard("bench")
          ? "組む"
          : n.id === "board"
            ? "読む"
            : "話す",
    );
  }
  if (screen !== "town") {
    if (swept) {
      hud.clear();
      swept = 0;
    }
    return;
  }
  swept = 1;
  const k = Math.min(devicePixelRatio || 1, 2),
    cw = Math.round(R.w * k),
    ch = Math.round(R.h * k);
  if (hudEl.width !== cw || hudEl.height !== ch) {
    hudEl.width = cw;
    hudEl.height = ch;
  }
  hud.clear();
  h2.setTransform(k * hud.k, 0, 0, k * hud.k, 0, 0);
  tags = [];
  if (talk) return;
  if (town.hidden(R.tilt)) {
    const [x, y] = V.toScreen(town.x, town.y, 7);
    h2.globalAlpha = 0.9;
    h2.strokeStyle = "#f1f2f3";
    h2.lineWidth = 2;
    h2.beginPath();
    h2.arc(x, y, 9, 0, 7);
    h2.stroke();
    h2.fillStyle = "#f1f2f3";
    h2.beginPath();
    h2.arc(x, y, 3.5, 0, 7);
    h2.fill();
  }
  h2.textAlign = "center";
  h2.textBaseline = "middle";
  for (const s of town.spots) {
    const d = Math.hypot(s.tx - town.x, s.ty - town.y);
    const [x, y] = V.toScreen(
      s.tx,
      s.ty,
      s.h + (s.id === "mech" ? 0 : s.id === "agent" || s.id === "guild" ? 17 : 11),
    );
    if (x < -60 || y < -30 || x > V.w + 60 || y > V.h + 30) continue;
    const yy = y < 74 && x > V.w - 250 ? 80 : y,
      nw = !heard(s.id),
      a = nw || d < 70 ? 1 : 0.6,
      me = s === n;
    h2.globalAlpha = a;
    h2.font = "700 14px " + face('"Zen Kaku Gothic New","Hiragino Sans",sans-serif');
    const tx = tr(
        SPOT_NAME[s.id] +
          (me && !inp.touch
            ? s.id === "mech"
              ? "  " + (inp.pad ? "A" : keyName(inp.bind.back)) + " 乗る"
              : s.id === "bench" && heard("bench")
                ? "  " + (inp.pad ? "A" : keyName(inp.bind.back)) + " 組む"
                : "  " +
                  (inp.pad ? "A" : keyName(inp.bind.back)) +
                  (s.id === "board" ? " 読む" : " 話す")
            : ""),
      ),
      w = h2.measureText(tx).width + 16;
    h2.fillStyle = me ? "rgba(241,242,243,.94)" : "rgba(19,20,23,.72)";
    h2.fillRect(x - w / 2, yy - 12, w, 24);
    tags.push({ x, y: yy, w, s });
    h2.fillStyle = me ? "#131417" : "#f1f2f3";
    h2.fillText(tx, x, yy + 1);
    if (nw) {
      h2.fillStyle = "#d8301f";
      const q = Math.sin(t * 4) * 1.2;
      h2.beginPath();
      h2.arc(x + w / 2, yy - 12, 5 + q, 0, 7);
      h2.fill();
    }
  }
  // 夜の放送。第五塔の声だけが、街まで届く
  {
    const o = air;
    air = (air + 1 / 60) % 88;
    if (save.done.length > 1 && air > 60) {
      if (o <= 60) snd.play("radio", 0.4);
      const u = air - 60,
        a = Math.min(1, u, (9 - u) / 1.5);
      if (a > 0) {
        h2.globalAlpha = a * 0.85;
        h2.font = "500 15px " + face('"Zen Kaku Gothic New",sans-serif');
        h2.shadowColor = "#131417";
        h2.shadowBlur = 8;
        h2.fillStyle = "#d5d2ca";
        const Y = V.w > 820 ? Math.min(58, V.h * 0.16) : V.h * 0.16;
        h2.fillText(tr("遠くの放送"), V.w / 2, Y - 22);
        h2.font = "700 18px " + face('"Zen Kaku Gothic New",sans-serif');
        h2.fillText(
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
        h2.shadowBlur = 0;
        h2.globalAlpha = 1;
      }
    }
  }
  // 用のある人が画面の外にいるときは、方角だけ示す
  const g = town.spots.find((s) => s.id === aim2());
  if (g) {
    const [x0, y0] = V.toScreen(g.tx, g.ty, 6);
    if (x0 < 10 || y0 < 10 || x0 > V.w - 10 || y0 > V.h - 20) {
      const [wx, wy] = town.lead(g, T),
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
        h2.globalAlpha = 0.92;
        h2.fillStyle = "#f1f2f3";
        h2.save();
        h2.translate(ex, ey);
        h2.rotate(a);
        h2.beginPath();
        h2.moveTo(12, 0);
        h2.lineTo(-6, 8);
        h2.lineTo(-6, -8);
        h2.fill();
        h2.restore();
        h2.font = "700 13px " + face('"Zen Kaku Gothic New",sans-serif');
        h2.textAlign = ex < 80 ? "left" : ex > V.w - 80 ? "right" : "center";
        h2.shadowColor = "#131417";
        h2.shadowBlur = 6;
        h2.fillText(tr(SPOT_NAME[g.id] ?? g.id), ex, ey + (Math.sin(a) > 0.3 ? -20 : 20));
        h2.shadowBlur = 0;
        tags.push({ x: ex, y: ey + (Math.sin(a) > 0.3 ? -10 : 10), w: 84, s: g });
      }
    }
  }
  h2.globalAlpha = 1;
}
let uk = 0;
function fit() {
  const r = view.getBoundingClientRect();
  R.resize(r.width, r.height);
  const k = inp.touch ? 1 : Math.max(1, Math.min(2.6, r.width / 1360, r.height / 765));
  if (Math.abs(k - uk) > 0.01) {
    uk = k;
    hud.k = k;
    document.documentElement.style.setProperty("--ui", k.toFixed(3));
  }
}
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
let prev = 0,
  acc = 0,
  slow = 0,
  frames = 0,
  T = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.1, (now - prev) / 1000 || 0);
  inp.poll(raw);
  prev = now;
  if (R.gl.isContextLost()) return;
  T += raw;
  fit();
  R.begin();
  // 重い端末では解像度を少しずつ下げる
  if (screen === "play" && !paused) {
    frames++;
    slow += raw;
    if (frames >= 90) {
      const a = slow / frames;
      if (a > 0.024) {
        if (R.quality > 0.5) R.quality = Math.max(0.5, R.quality - 0.15);
        else R.lite = true;
      }
      frames = 0;
      slow = 0;
    }
  }
  if (game && screen === "play") {
    const g = game;
    R.zoom = Math.max(0.8, Math.sqrt(R.w * R.h) / (inp.touch ? 590 : 660));
    const m = MOOD[mission.id];
    if (!m) throw new Error(`照明が未設定です: ${mission.id}`);
    R.amb = [m[0], m[1], m[2]];
    R.storm = m[3];
    R.snow = mission.map === "mill" ? 0 : mission.map === "lift" ? 0.3 : 1;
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
      (mission.type === "duel" && !g.objText.startsWith("とどめ")) ||
      (g.wh && g.wh.boss()) ||
      (g.boss && !g.boss.dead);
    if (g.alt?.kind === "quiet") g.heat = 0;
    snd.level = boss ? 2 : g.heat > 0 ? 1 : 0;
    if (!paused)
      snd.music(g.result ? "field" : boss ? "boss" : g.heat > 0 ? "battle" : "field", 2.2);
    let dt = 0;
    if (!paused) {
      acc += raw;
      let n = 0;
      while (acc >= 1 / 60 && n++ < 4) {
        g.step(1 / 60, R);
        dt += 1 / 60;
        acc -= 1 / 60;
      }
      if (n >= 4) acc = 0;
      g.camera(R, raw);
    }
    R.dim = g.p.dead ? Math.min(0.45, (2.8 - g.ended) * 0.2) : 0;
    g.render(R, dt);
    R.draw(T, dt, g.p.x, g.p.y);
    hud.draw(g, R, inp.touch, raw);
    for (const [i, k] of weaponSlots) {
      const e = pad.querySelector<HTMLElement>(`[data-k=${k}]`)!,
        w = g.spec.wp[i],
        s = e.querySelector("small")!,
        tx = w.ammo > 0 ? String(g.p.ammo[i]) : "∞";
      if (s.textContent !== tx) s.textContent = tx;
      e.style.setProperty(
        "--c",
        String(w.cd > 0.5 ? Math.round(Math.min(1, g.p.cd[i] / w.cd) * 100) : 0),
      );
    }
    const kit = pad.querySelector("[data-k=repair] small")!;
    if (kit.textContent !== String(g.p.kits)) kit.textContent = String(g.p.kits);
    if (g.result && g.ended <= 0) finish();
  } else if (scene && screen === "film") {
    if (scene.render(R, T, raw)) skip();
    else R.draw(T, raw, scene.px, scene.py);
  } else if (film && screen === "film") {
    if (film.render(R, stage, A.uv, T, raw)) skip();
    else R.draw(T, raw, film.px, film.py);
  } else if (set3 === "town" && screen !== "play") townView(T, raw);
  else {
    R.snow = 1;
    stageView(T, raw);
    R.draw(T, raw, sx, sy);
  }
  guide(screen === "play" ? game : null);
  snd.tick();
}
async function start(d?: { save?: unknown }) {
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('900 60px "Noto Serif TC"', "八二一北"),
        document.fonts.load('400 40px "Dela Gothic One"', "灰域残存"),
      ]),
      new Promise((r) => setTimeout(r, 2200)),
    ]);
  } catch {
    /* 端末の書体で代える */
  }
  A = atlas();
  try {
    load(
      JSON.parse(
        desk?.load() ||
          localStorage.getItem(KEY) ||
          (DEMO ? null : localStorage.getItem("kaiiki-demo-1")) ||
          "null",
      ),
    );
  } catch {
    /* 保存なし */
  }
  if (d?.save) load(d.save);
  snd.mute(save.set.mute);
  applySet();
  try {
    R = new Renderer(view);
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
      ui,
    );
    console.error(e);
    return;
  }
  view.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    clearTimeout(lostT);
    lostT = window.setTimeout(() => {
      lost = true;
      if (screen === "play") {
        if (paused) render();
        else pause(true);
      }
    }, 1500);
    pause(true);
  });
  view.addEventListener("webglcontextrestored", () => {
    clearTimeout(lostT);
    lost = false;
    const o = R;
    R = new Renderer(view);
    R.camX = o.camX;
    R.camY = o.camY;
    R.zoom = o.zoom;
    R.quality = o.quality;
    R.setAtlas(A.cv);
    fit();
    if (game) world(game.w);
    else {
      gone = true;
      place(set3);
    }
    if (paused) render();
  });
  stage = new World(82, "shaft");
  insets();
  applySet();
  R.setAtlas(A.cv);
  fit();
  mode();
  town.repair(save.wear);
  show("title");
  requestAnimationFrame(frame);
}
interface Hot {
  snapshot(f: () => unknown): void;
  ready?(f: (d: { save?: unknown }) => void): void;
  data?: { save?: unknown };
}
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;
hot?.snapshot?.(() => ({ save }));
function boot(data?: { save?: unknown }) {
  start(data).catch((error) => {
    console.error(error);
    ui.textContent = tr("ゲームを起動できませんでした。");
  });
}
if (hot?.ready) hot.ready(boot);
else boot(hot?.data);
// 動作確認用の取っ手
const debug = {
  get game() {
    return game;
  },
  get save() {
    return save;
  },
  get R() {
    return R;
  },
  inp,
  missing,
  tr,
  show,
  snd,
  town,
  get film() {
    return film;
  },
  get scene() {
    return scene;
  },
  use,
  FOLK,
  go(id: string) {
    mission = id === "range" ? RANGE : MISSIONS.find((m) => m.id === id)!;
    sortie();
  },
};

Object.assign(window, { kaiiki: debug });
