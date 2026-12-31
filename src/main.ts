// 画面の切り替え、保存、毎フレームの進行
import { tr, setLang, lang, missing, face } from "./i18n/i18n";
import type { Lang } from "./i18n/i18n";
import { Renderer } from "./render/gl";
import { World } from "./world/world";
import { Game } from "./game/game";
import { Hunt } from "./game/hunt";
import type { Result } from "./game/game";
import { Hud, scaled } from "./ui/hud";
import { Input } from "./platform/input";
import { Sound } from "./platform/audio";
import { mech } from "./render/models";
import {
  ALIAS,
  COND,
  OP,
  PAINT,
  TAIL,
  TRAIT,
  BODIES,
  ENDINGS,
  GENS,
  LEGS,
  LISTS,
  MISSIONS,
  RANGE,
  RECORDS,
  SLOTS,
  START,
  spec,
} from "./content/data";
import { atlas, builder, paint, shifted, OX, OY } from "./world/shaftmap";
import { Town, MX, MY } from "./game/town";
import type { Spot } from "./game/town";
import { Film } from "./ui/film";
import { ACH } from "./content/ach";
import type { AchCtx } from "./content/ach";
import { Scene, SCENE_NAME } from "./ui/scenes";
import type { SceneId } from "./ui/scenes";
import { FOLK, SPOT_NAME } from "./content/folk";
import type { Say } from "./content/folk";
import type { Loadout, Mission, Slot, Weapon } from "./content/data";

interface Save {
  money: number;
  own: string[];
  lo: Loadout;
  done: string[];
  tut: number;
  rank: Record<string, string>;
  read: number;
  heard: string[];
  wear: number;
  lost: number;
  flag: string[];
  cond: string[];
  best: Record<string, number>;
  paint: string;
  ach: string[];
  /** 前の冬までに果たした任務 */ past: string[];
  lap: number;
  set: {
    auto: boolean;
    calm: boolean;
    easy: boolean;
    mute: boolean;
    bgm: number;
    sfx: number;
    vibe: boolean;
    lite: boolean;
    keys: Record<string, string>;
    lang: Lang;
  };
}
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
const DEMO = document.documentElement.hasAttribute("data-demo"),
  TRIAL = ["m1", "m2", "n1", "q1"];
const KEY = DEMO ? "kaiiki-demo-1" : "kaiiki-save-1",
  knew = () => [...new Set([...save.past, ...save.done])],
  recs = () =>
    RECORDS.filter((x) => (x.need.match(/[a-z]\d/g) || []).every((q) => knew().includes(q))),
  $ = (s: string) => document.querySelector(s) as HTMLElement,
  yen = (n: number) => Math.round(n).toLocaleString("ja-JP");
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
    keys: { ...Input.DEF },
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
      set: { ...f.set, ...s.set },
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
  last: {
    res: Result;
    pay: number;
    ammo: number;
    log: [string, string][];
    fix: number;
    first: boolean;
    rank: string;
    why: string;
    next: string;
  } | null = null,
  back: Screen = "title";

const btn = (act: string, label: string, cls = "", extra = "") =>
  `<button data-act="${act}" class="${cls}" ${extra}>${label}</button>`;
/** 片方を果たすと、もう片方は消える組 */
const EITHER = [
    ["r1", "r2"],
    ["f1", "f2", "f3"],
  ],
  shut = (id: string) =>
    EITHER.some((g) => g.includes(id) && g.some((x) => x !== id && save.done.includes(x))),
  other = (id: string) =>
    EITHER.find((g) => g.includes(id) && g.every((x) => !save.done.includes(x)));
const met = (n: string) => save.done.includes(n) || (n === "r1" && save.done.includes("r2")),
  seen = () => ["f1", "f2", "f3"].some((k) => save.done.includes(k));
const open = (m: Mission) =>
  DEMO
    ? TRIAL.includes(m.id) && (m.id === "q1" ? ["n1"] : m.need).every(met)
    : m.need.every(met) && !shut(m.id);
const conds = (m: Mission) => (save.done.includes(m.id) ? save.cond : []),
  bonus = (m: Mission) =>
    1 + COND.filter((c) => conds(m).includes(c.id)).reduce((a, c) => a + c.bonus, 0),
  payOf = (m: Mission) =>
    Math.round(
      (save.done.includes(m.id) ? m.pay * (conds(m).length ? 0.6 : 0.4) : m.pay) * bonus(m),
    ),
  total = () => Object.values(save.best).reduce((a, b) => a + b, 0),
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
    $("#film").innerHTML = "";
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
  document.body.dataset.s = s;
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
  const [w, x] = t.lines[t.i];
  sayEl.innerHTML = `<b>${w}</b><p>${x}</p>`;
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
function render() {
  const m = mission;
  if (screen === "play") {
    ui.innerHTML = paused
      ? `<div class="sheet mid"><h2>一時停止</h2>${lost ? '<p class="warn">描画が途切れました。戻らないときは、ページを開き直してください。任務の達成状況と機体は保存されています。</p>' : ""}<p>${game?.objText ?? ""}</p>${toggles()}${btn("resume", "戦闘に戻る", "go")}${btn("help", "操作を見る")}${btn("retry", "最初からやり直す")}${btn("abort", "依頼を破棄して戻る")}</div>`
      : "";
    return;
  }
  if (screen === "title")
    ui.innerHTML = `<div class="title"><h1>ナイトジャー</h1><p class="yomi">灰域残存</p>${DEMO ? '<p class="trial">体験版</p>' : ""}<p>夜鷹が一羽、凍った街に残っている。</p></div><div class="menu">${save.done.length ? btn("town", "続きから", "go") + btn("reset", "最初から") : btn("film", "はじめる", "go")}${btn("help", "操作")}${langBtn()}${desk ? btn("quit", "ゲームを終わる") : ""}</div>`;
  if (screen === "film") ui.innerHTML = `<div class="skip">${btn("skip", "飛ばす")}</div>`;
  if (screen === "launch") ui.innerHTML = `<div class="skip">${btn("skip", "飛ばす")}</div>`;
  if (screen === "town") ui.innerHTML = "";
  if (screen === "menu")
    ui.innerHTML = `<div class="sheet mid"><h2>ナイトジャー</h2>${toggles()}${btn("town", "街に戻る", "go")}<div class="two">${btn("records", "記録")}${btn("help", "操作")}${langBtn()}${inp.touch ? "" : btn("keys", "キーを変える")}${desk || document.fullscreenEnabled ? btn("full", (desk ? desk.isFull() : document.fullscreenElement) ? "全画面をやめる" : "全画面にする") : ""}${btn("title", "表題へ")}${desk ? btn("quit", "ゲームを終わる") : ""}</div></div>`;
  if (screen === "keys")
    ui.innerHTML = `<div class="sheet mid"><h2>キーを変える</h2><p class="meta">変えたい操作を選び、新しいキーを押す。Escでやめる。</p><div class="keyset">${KEYS.map(([k, l]) => `<button data-act="key" data-id="${k}" class="${waitKey === k ? "go" : ""}"><span>${l}</span><b>${waitKey === k ? "キーを押す" : keyName(inp.bind[k])}</b></button>`).join("")}</div><div class="row">${btn("keydef", "元に戻す")}${btn("menu", "戻る", "go")}</div></div>`;
  if (screen === "hatch")
    ui.innerHTML = `<div class="sheet mid"><h2>夜鳥三番機</h2><p>${save.wear > 0.55 ? "装甲の継ぎ目から、まだ煙が細く出ている。" : save.wear > 0.25 ? "新しい傷がいくつか増えている。動くのに支障はない。" : "傷はあらかた塞がっている。"}</p>${btn("base", "依頼を選んで出撃する", "go")}${seen() ? btn("again", "もう一度、最初の冬から") : ""}${btn("range", "試し撃ちをする")}${btn("garage", "部品を替える")}<h3>塗装</h3><div class="row paint">${PAINT.map((p) => (total() >= p.need ? `<button data-act="paint" data-id="${p.id}" aria-pressed="${save.paint === p.id}"><i style="background:rgb(${p.c[0].map((v) => (v * 235) | 0).join(",")});border-color:rgb(${p.c[1].map((v) => (v * 235) | 0).join(",")})"></i>${p.name}</button>` : `<button disabled>条件の合計 +${p.need}%</button>`)).join("")}</div>${btn("town", "降りる")}</div>`;
  if (screen === "help")
    ui.innerHTML = `<div class="sheet"><h2>操作</h2>${help()}${toggles()}<h3>戦い方</h3><ul><li>撃ち続けると敵の衝撃がたまり、満ちるとブレイクします。ブレイク中は損傷が1.6倍です。</li><li>炉はブーストと光学兵器で減ります。使い切るとオーバーヒートし、半分戻るまでブーストできません。</li><li>赤く光る熱の漏れ口に立つと、炉の戻りが2倍になります。</li><li>建物は壊せます。壁越しの狙撃機には、榴弾か垂直誘導弾が効きます。</li></ul>${btn("back", "戻る", "go")}</div>`;
  if (screen === "base") {
    const fresh = recs().length - save.read;
    ui.innerHTML = `<div class="sheet board"><header><h2>依頼一覧</h2><b class="money">${yen(save.money)}<small>クレジット</small></b></header><ul class="jobs">${MISSIONS.filter(
      open,
    )
      .sort((a, b) => +save.done.includes(a.id) - +save.done.includes(b.id))
      .map((x) => {
        const d = save.done.includes(x.id);
        return `<li><button data-act="brief" data-id="${x.id}" class="note ${PAPER[x.client] || "kraft"} ${d ? "done" : ""}"><small class="from">${x.client}</small><strong>${x.title}</strong><span>${x.place}</span><span class="pay">${d ? `<b class="rk">${save.rank[x.id] || ""}</b>再受注 ${yen(x.pay * 0.4)}${save.best[x.id] ? ` 条件+${save.best[x.id]}%` : ""}` : `<b>${x.pay ? yen(x.pay) : "記載なし"}</b>`}</span><i aria-label="危険度${x.danger}">${"<em></em>".repeat(x.danger)}</i>${d ? '<u class="stamp">済</u>' : ""}</button></li>`;
      })
      .join(
        "",
      )}</ul><div class="row">${fin() ? btn("trial", "体験版は、ここまで", "go", 'style="flex:1 1 100%"') : ""}${btn("garage", "機体を組む")}${btn("records", fresh > 0 ? `記録 新着${fresh}` : "記録")}${btn("town", "街に戻る")}</div></div>`;
  }
  if (screen === "records") {
    const l = recs();
    ui.innerHTML = `<div class="sheet"><header><h2>記録</h2><b class="money">${l.length}<small>/ ${RECORDS.length}</small></b></header><div class="recs">${l.map((x, i) => `<details ${i >= save.read ? "open" : ""}><summary>${x.title}${i >= save.read ? '<b class="new">新着</b>' : ""}</summary><p>${save.flag.includes("spare") ? x.text.replace("操縦席から見つかった", "塢の扉に挟んであった") : x.text}</p></details>`).join("")}</div><h3>実績 ${save.ach.length}/${ACH.length}</h3><ul class="ach">${ACH.map((a) => `<li class="${save.ach.includes(a.id) ? "on" : ""}"><b>${a.name}</b><span>${a.text}</span></li>`).join("")}</ul><h3>映像</h3><div class="two">${btn("replay", "夜鷹", "", 'data-id="open"')}${(
      [
        ["azuma", "m4"],
        ["owl", "m5"],
        ["f1", "f1"],
        ["f2", "f2"],
        ["f3", "f3"],
      ] as const
    )
      .filter(([, q]) => knew().includes(q))
      .map(([k]) => btn("replay", SCENE_NAME[k], "", `data-id="${k}"`))
      .join("")}</div>${btn("town", "街に戻る", "go")}</div>`;
    save.read = l.length;
    store();
    award();
  }
  if (screen === "brief") {
    const s = spec(save.lo),
      over = s.weight > s.load,
      d = save.done.includes(m.id);
    ui.innerHTML = `<div class="sheet board one"><div class="paper ${PAPER[m.client] || "kraft"}"><small class="from">${m.client}</small><h2>${m.title}</h2><p class="goal"><b>達成条件</b>${m.goal}</p><p class="big"><span>報酬</span><b id="pay">${m.pay ? yen(payOf(m)) : "記載なし"}</b></p>${!d && other(m.id) ? '<p class="either">これを果たすと、もう一方の依頼は受けられなくなります。</p>' : ""}${m.brief.map((t) => `<p>${t}</p>`).join("")}<p class="meta">作戦名 ${OP[m.id]}<br>場所 ${m.place}${ALIAS[m.id] ? "(" + ALIAS[m.id] + ")" : ""}<br>時刻 ${m.time}</p></div>${d ? `<details class="cond" ${save.cond.length ? "open" : ""}><summary>出撃条件を重ねる</summary><p class="meta">重ねるほど報酬が増え、記録の合計で塗装が増える。${save.best[m.id] ? `これまでの最高は+${save.best[m.id]}%` : ""}</p><div class="set">${COND.map((c) => `<label for="c-${c.id}"><input type="checkbox" id="c-${c.id}" data-cond="${c.id}" ${save.cond.includes(c.id) ? "checked" : ""}><span><b>${c.name}</b> ${c.kanji} +${Math.round(c.bonus * 100)}%<br>${c.text}</span></label>`).join("")}</div><p class="meta">この条件の報酬 <b id="pay2">${yen(payOf(m))}</b></p></details>` : ""}${over ? '<p class="warn">積載量を超えています。機体を軽くしてください。</p>' : ""}<div class="row sortie">${over ? "" : btn("sortie", "出撃する", "red")}${btn("garage", "機体を組む")}${btn("base", "戻る")}</div></div>`;
  }
  if (screen === "trial")
    ui.innerHTML = `<div class="sheet mid"><h2>体験版は、ここまで</h2><p>この先で、ヨダカは凍った故郷へ向かいます。街の下を、長いものが泳いでいます。</p><p>製品版には、18の任務と3つの結末があります。</p><p class="meta">ここまでの記録は、製品版でそのまま続けられます。</p>${btn("town", "街に戻る", "go")}${btn("title", "表題へ")}${desk ? btn("quit", "ゲームを終わる") : ""}</div>`;
  if (screen === "garage") garage();
  if (screen === "result" && last) {
    const L = last,
      w = L.res.win,
      net = w ? Math.max(0, L.pay - L.ammo - L.fix) : 0;
    ui.innerHTML = `<div class="sheet"><h2>${w ? "任務完了" : "任務失敗"}</h2><p>${L.res.reason}</p>${w ? `<p class="rank"><b>${L.rank}</b><span>評価${L.res.time <= m.par ? "" : " 目安 " + Math.floor(m.par / 60) + "分" + (m.par % 60) + "秒"}<br>${L.why}<br><i>${L.next}</i></span></p>` : ""}${w && L.first ? (L.res.after ?? m.after).map((t) => `<p class="after">${t}</p>`).join("") : ""}${w ? `<dl><dt>報酬</dt><dd>${yen(L.pay)}</dd><dt>弾薬費</dt><dd>${L.ammo ? "-" : ""}${yen(L.ammo)}</dd><dt>修理費</dt><dd>${L.fix ? "-" : ""}${yen(L.fix)}</dd><dt class="sum">受取</dt><dd class="sum">${yen(net)}</dd></dl>` : `<p>回収班が機体を引き揚げた。</p>${ADVICE[m.id] ? `<p class="after">${ADVICE[m.id]}</p>` : ""}<div class="set"><label for="s-easy"><input type="checkbox" id="s-easy" data-set="easy" ${save.set.easy ? "checked" : ""}><span>受ける損傷を減らす</span></label></div>${L.pay ? `<dl><dt>残骸の買い取り</dt><dd>${yen(L.pay)}</dd></dl>` : ""}`}${L.log.length ? `<details class="cond log"><summary>無線を読み返す</summary>${L.log.map(([w, x]) => `<p><b>${w}</b>${x}</p>`).join("")}</details>` : ""}<p class="meta">撃破 ${L.res.kills}機<br>所要 ${Math.floor(L.res.time / 60)}分${Math.floor(L.res.time % 60)}秒</p><div class="row">${w ? (ENDINGS[m.id] ? btn("ending", "結末を見る", "go") : btn(fin() ? "trial" : "town", "機体を降りる", "go")) : btn("retry", m.id === "f1" && Hunt.from > 1 ? "続きの場面から再出撃する" : "再出撃する", "red")}${w && fin() ? "" : btn("garage", "機体を組む") + (w ? btn("base", "次の依頼へ") : btn("town", "機体を降りる"))}</div></div>`;
  }
  if (screen === "ending") {
    const e = ENDINGS[m.id];
    ui.innerHTML = `<div class="sheet tell"><h2>${e.title}</h2>${[
      "r1",
      "r2",
      "q3",
      "k2",
      "spare",
      "kill",
      "mute",
      "voice",
    ]
      .filter((k) => TAIL[m.id][k] && (save.done.includes(k) || save.flag.includes(k)))
      .map((k) => TAIL[m.id][k])
      .concat(m.id === "f1" ? "ツグミはその日、管制の記録に一行だけ書いた。「晴れ」。" : e.text[4])
      .map((t) => `<p>${t}</p>`)
      .join(
        "",
      )}<p class="meta">ナイトジャー 灰域残存 おわり</p><p class="meta">${save.lap < 2 ? "最初の冬から、もう一度始められます。機体と部品は残ります。" : ""}</p>${btn("town", "街に戻る", "go")}${btn("again", "もう一度、最初の冬から")}${btn("ending", "もう一度見る")}</div>`;
  }
  // 下のボタン列は動かさず、中身だけを送る
  const sh = ui.querySelector<HTMLElement>(".sheet:not(.garage):not(.mid)"),
    foot = sh?.lastElementChild;
  if (sh && foot && sh.children.length > 1) {
    const d = document.createElement("div");
    d.className = "scroll";
    while (sh.firstElementChild !== foot) d.append(sh.firstElementChild!);
    sh.prepend(d);
    const nx = document.createElement("button");
    nx.className = "nx";
    nx.textContent = "続き ▼";
    nx.onclick = () => d.scrollBy({ top: d.clientHeight * 0.7 });
    d.after(nx);
    const more = () => {
      const m = d.scrollHeight - d.clientHeight - d.scrollTop > 6;
      d.classList.toggle("more", m);
      nx.disabled = !m;
      if (m) nx.hidden = false;
      else
        setTimeout(() => {
          nx.hidden = !d.classList.contains("more");
        }, 1600);
    };
    d.addEventListener("toggle", () => more(), true);
    d.addEventListener("scroll", more, { passive: true });
    more();
    setTimeout(more, 60);
  }
}
const help = () =>
  inp.pad
    ? `<dl class="keys"><dt>左スティック</dt><dd>移動</dd><dt>右スティック</dt><dd>照準。倒さなければ近い敵へ自動で合う</dd><dt>RT / LT</dt><dd>右腕 / 左腕の武器</dd><dt>RB</dt><dd>肩の武器</dd><dt>A</dt><dd>短く押すと緊急回避、押し続けると高速移動。街では話す</dd><dt>X</dt><dd>リペア(3回まで)</dd><dt>Start</dt><dd>一時停止</dd></dl>`
    : inp.touch
      ? `<dl class="keys"><dt>画面左をなぞる</dt><dd>移動</dd><dt>ブースト</dt><dd>短く押すと緊急回避、押し続けると高速移動</dd><dt>右腕 / 左腕 / 肩</dt><dd>攻撃。照準は近い敵へ自動で合う</dd><dt>リペア</dt><dd>装甲を${save.lo.body === "kagami" ? 5 : 4}割回復(3回まで)</dd></dl>`
      : `<dl class="keys"><dt>${["up", "left", "down", "right"].map((k) => keyName(inp.bind[k])).join(" ")}</dt><dd>移動</dd><dt>マウス</dt><dd>照準。敵の近くに置くと追尾</dd><dt>左 / 右クリック</dt><dd>右腕 / 左腕の武器(左腕は${keyName(inp.bind.melee)}でも)</dd><dt>${keyName(inp.bind.back)}</dt><dd>肩の武器</dd><dt>${keyName(inp.bind.dash)}</dt><dd>短く押すと緊急回避、押し続けると高速移動</dd><dt>${keyName(inp.bind.fix)}</dt><dd>装甲を${save.lo.body === "kagami" ? 5 : 4}割回復(3回まで)</dd><dt>Esc / M</dt><dd>一時停止 / 消音</dd></dl>`;
const toggles = () =>
  `<div class="set">${(
    [
      ["auto", "右腕の自動射撃(タッチ操作時)"],
      ["calm", "画面の揺れを抑える"],
      ["easy", "受ける損傷を減らす"],
      ["lite", "描画を軽くする"],
      ["vibe", "コントローラーの振動"],
      ["mute", "音を消す"],
    ] as const
  )
    .filter(([k]) => k !== "auto" || inp.touch)
    .map(
      ([k, l]) =>
        `<label for="s-${k}"><input type="checkbox" id="s-${k}" data-set="${k}" ${save.set[k] ? "checked" : ""}><span>${l}</span></label>`,
    )
    .join("")}${(
    [
      ["bgm", "曲"],
      ["sfx", "効果音"],
    ] as const
  )
    .map(
      ([k, l]) =>
        `<label class="vol" for="s-${k}"><span>${l}</span><input type="range" id="s-${k}" data-vol="${k}" min="0" max="10" step="1" value="${save.set[k]}"><b>${save.set[k]}</b></label>`,
    )
    .join("")}</div>`;
const langBtn = () =>
  (
    [
      ["ja", "日本語"],
      ["en", "English"],
      ["zh", "简体中文"],
    ] as const
  )
    .filter(([k]) => k !== save.set.lang)
    .map(([k, n]) => btn("lang", n, "", `data-id="${k}" translate="no"`))
    .join("");
const KEYS: [string, string][] = [
  ["up", "上へ"],
  ["left", "左へ"],
  ["down", "下へ"],
  ["right", "右へ"],
  ["dash", "ブースト"],
  ["melee", "左腕"],
  ["back", "肩"],
  ["fix", "リペア"],
];
const keyName = (c: string) =>
  (
    {
      Space: "スペース",
      ShiftLeft: "左Shift",
      ShiftRight: "右Shift",
      ControlLeft: "左Ctrl",
      Tab: "Tab",
      ArrowUp: "↑",
      ArrowDown: "↓",
      ArrowLeft: "←",
      ArrowRight: "→",
    } as Record<string, string>
  )[c] || c.replace(/^Key|^Digit/, "");
let waitKey = "";
const applySet = () => {
  if (lang !== save.set.lang) setLang(save.set.lang);
  inp.bind = { ...Input.DEF, ...save.set.keys };
  inp.vibe = save.set.vibe;
  if (R) {
    R.lite = save.set.lite;
    R.quality = save.set.lite ? 0.6 : inp.touch ? 0.85 : 1;
  }
  snd.volume(save.set.bgm / 10, save.set.sfx / 10);
};

/** 依頼主ごとの紙 */
const PAPER: Record<string, string> = {
  灰拾い組合: "kraft",
  北環熱源公社: "form",
  公社の担当者: "memo",
  食堂のトキ: "slip",
  ツグミ: "memo",
  記録番コヨミ: "ledger",
  差出人不明: "burnt",
  テオリア気象機構: "form",
};
let pick = "";
function facts(s: Slot, id: string): [string, number, number][] {
  if (s === "body") {
    const b = BODIES.find((x) => x.id === id)!;
    return [
      ["装甲", b.ap, 7000],
      ["安定", b.poise, 700],
      ["重量", b.w, 60],
    ];
  }
  if (s === "legs") {
    const l = LEGS.find((x) => x.id === id)!;
    return [
      ["装甲", l.ap, 3500],
      ["積載", l.load, 220],
      ["速度", l.speed, 200],
      ["回避", l.dash, 740],
    ];
  }
  if (s === "gen") {
    const g = GENS.find((x) => x.id === id)!;
    return [
      ["容量", g.en, 1600],
      ["回復", g.regen, 560],
      ["重量", g.w, 20],
    ];
  }
  const w = LISTS[s].find((x) => x.id === id) as Weapon;
  const dps = (w.dmg * w.n) / w.cd;
  return [
    ["毎秒の威力", Math.round(dps), 420],
    ["一発", w.dmg * w.n, 1300],
    ["射程", w.range, 820],
    ["重量", w.w, 36],
  ];
}
function garage() {
  const list = LISTS[slot];
  const keep = ui.querySelector(".parts")?.scrollTop ?? 0;
  const bar = (n: string, v: number, mx: number, t = yen(v)) =>
    `<div class="stat"><span>${n}</span><b>${t}</b><u style="--v:${Math.min(100, (v / mx) * 100)}%"></u></div>`;
  const eqId = save.lo[slot];
  if (!list.some((p) => p.id === pick)) pick = eqId;
  const p = list.find((x) => x.id === pick)!,
    own = save.own.includes(pick),
    can = save.money >= p.price,
    now = facts(slot, eqId),
    nxt = spec({ ...save.lo, [slot]: pick }),
    same = pick === eqId,
    sgn = (d: number, low = false) =>
      !d ? "" : `<em class="${d > 0 !== low ? "up" : "dn"}">${d > 0 ? "+" : ""}${yen(d)}</em>`;
  const row2 = facts(slot, pick)
    .map(([n, v, x], k) => {
      const o = now[k][1],
        w = n === "重量";
      return `<div><span>${n}</span><b>${yen(v)}</b>${sgn(v - o, w)}<u style="--v:${Math.min(100, (v / x) * 100)}%;--o:${Math.min(100, (o / x) * 100)}%"></u></div>`;
    })
    .join("");
  ui.innerHTML = `<div class="pins">${SLOTS.map((x) => `<button data-act="slot" data-id="${x.id}" data-pin="${x.id}" aria-pressed="${x.id === slot}">${x.name}</button>`).join("")}</div><div class="sheet garage"><header><h2>機体を組む</h2><b class="money">${yen(save.money)}<small>クレジット</small></b></header><div class="sum4">${bar("装甲", nxt.ap, 10400)}${bar("速度", nxt.speed, 220)}${bar("炉", nxt.en, 1600)}<div class="stat ${nxt.weight > nxt.load ? "over" : ""}"><span>${nxt.weight > nxt.load ? "積載超過" : "積載"}</span><b>${nxt.weight}/${nxt.load}</b><u style="--v:${Math.min(100, (nxt.weight / nxt.load) * 100)}%"></u></div></div><div class="tabs" role="group" aria-label="部位">${SLOTS.map((x) => `<button data-act="slot" data-id="${x.id}" aria-pressed="${x.id === slot}" class="${LISTS[x.id].some((p) => !save.own.includes(p.id) && p.price <= save.money) ? "can" : ""}">${x.name}</button>`).join("")}</div><div class="parts">${list
    .map((q) => {
      const o = save.own.includes(q.id),
        e = q.id === eqId;
      return `<button data-act="pick" data-id="${q.id}" aria-pressed="${q.id === pick}" class="${e ? "eq" : o ? "own" : save.money >= q.price ? "" : "far"}"><b>${q.name}<small>${ALIAS[q.id] || ""}</small></b><span>${e ? "装備中" : o ? "所持" : yen(q.price)}</span></button>`;
    })
    .join(
      "",
    )}</div><div class="cmp"><p>${p.desc}</p>${TRAIT[p.id] ? `<p class="trait">${TRAIT[p.id]}</p>` : ""}<div class="facts">${row2}</div></div><div class="row">${same ? '<span class="tag">装備中</span>' : own ? btn("equip", "装備する", "go", `data-id="${p.id}"`) : btn("buy", can ? `${yen(p.price)}で買う` : `あと${yen(p.price - save.money)}`, can ? "go" : "", `data-id="${p.id}" ${can ? "" : "disabled"}`)}${btn(back === "brief" ? "tobrief" : "range", back === "brief" ? "依頼内容へ戻る" : "試し撃ち")}${back === "brief" ? "" : btn("town", "街に戻る")}</div></div>`;
  const q = ui.querySelector(".parts");
  if (q) q.scrollTop = keep;
}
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
    conds(mission),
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
  (["r", "l", "b"] as const).forEach((k, i) => {
    pad.querySelector(`[data-k=${k}] b`)!.textContent = s.wp[i].short;
  });
  show("play");
  const pl = $("#place");
  pl.innerHTML = `<i>${OP[mission.id]}</i>${mission.place}<small>${ALIAS[mission.id] || ""}</small>`;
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
/** 初めて起きた時に一度だけ出す説明 */
/** 負けた後の一言。敗因が先、無ければ任務ごと */
const ADVICE: Record<string, string> = {
  q1: "扇の中へ入らない。見回りは角で立ち止まる。背中へ回れば、刀は音がしない",
  q2: "灯した管どうしをつなぐように進む。残りの熱が半分を切ったら、次の袋より先に管へ",
  q3: "列の前に敵がいると、みんな止まる。まず前を空けて、次に後ろ",
  f3: "橙の矢印が付いた敵が、列を狙っている。戦車と狙撃から先に",
  m1: "止まって撃ち合わない。撃ちながら横へ動くと、大半は外れる",
  m2: "車列を先に。護衛は後からでも追いつける",
  n1: "一つ読み出したら、敵が集まる前に次へ走る",
  k1: "押し型の下は敵も潰れる。赤い枠が出たら離れて、追ってくる敵を下に置く",
  k2: "縁で戦わない。留め具は片方ずつ、敵を減らしてから外す",
  m3: "橙の矢印が付いた敵は、熱源を狙っている。そこから落とす。砕氷車は横か後ろから斬ると崩れる",
  r1: "炉は脇から撃てる。敵を全部倒す必要はない",
  r2: "帳簿を三冊取ったら、残りの敵は放って帰投地点へ走る",
  n2: "柱の影が落ちたら、立ち止まらず横へ",
  m4: "記録を三つ読んだら、残りの敵は放っておいていい",
  m5: "張りつくと排熱が来る。斬ったら離れ、白い線が満ちた時にまた入る",
  f1: "砲を先に潰す。炉が開いたら、斬るのが一番効く",
  f2: "橙の矢印が付いた敵が、制御核を狙っている。南からの砕氷車は横から崩す",
};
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
const tutKey = (i: number) => {
  const n = (k: string) => keyName(inp.bind[k]);
  return (
    [
      ["up", "left", "down", "right"].map(n).join(" ") + " で移動",
      `${n("dash")}を短く押して緊急回避`,
      `${n("dash")}を押し続けて高速移動。炉が減る`,
      TUT[3].d,
      `敵を照準に入れて ${n("back")} で誘導弾`,
      TUT[5].d,
    ][i] ?? TUT[i].d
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
      hint.dataset.k = "tip";
      hint.classList.add("low");
      hint.textContent =
        (tipNow === "fix"
          ? inp.touch
            ? "「リペア」を押す。"
            : inp.pad
              ? "Xを押す。"
              : keyName(inp.bind.fix) + "を押す。"
          : "") + TIPS[tipNow];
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
      hint.dataset.k = "walk";
      hint.textContent = inp.touch
        ? "床や人を軽く叩くと、そこまで歩く"
        : inp.pad
          ? "左スティックで歩く。Aで話す"
          : ["up", "left", "down", "right"].map((k) => keyName(inp.bind[k])).join(" ") +
            " で歩く。クリックした場所へも歩く";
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
      : tutKey(save.tut);
  if (s.k === "r" && inp.touch && !save.set.auto) t = "右腕:押している間、撃ち続ける";
  hint.textContent = t;
  hint.dataset.k = s.k;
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
    cb = Math.round((bonus(mission) - 1) * 100);
  {
    const odd = g.alt ? Math.round(g.alt.alarms * 16 + (1 - (res.share ?? 1)) * 60) : 0,
      pt =
        100 -
        odd -
        (res.dmg / g.p.max) * 45 -
        Math.max(0, res.time / mission.par - 1) * 60 -
        (3 - g.p.kits) * 5,
      why = `${odd ? (g.alt!.kind === "sneak" ? "見つかった" : "はぐれた人") + ` -${odd} / ` : ""}被弾 -${Math.round((res.dmg / g.p.max) * 45)} / 時間 -${Math.round(Math.max(0, res.time / mission.par - 1) * 60)} / 修理剤 -${(3 - g.p.kits) * 5}。`,
      next = `評価点 ${Math.round(pt)}${pt >= 78 ? "" : `</i><i>${pt >= 58 ? "Sは78" : pt >= 34 ? "Aは58" : "Bは34"}点から`}`,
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
    if (
      res.win &&
      (!save.rank[mission.id] || "SABC".indexOf(rank) < "SABC".indexOf(save.rank[mission.id]))
    )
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
  if (screen === "help" || screen === "brief") render();
}

const ACT: Record<string, (id: string) => void> = {
  keys: () => {
    waitKey = "";
    show("keys");
  },
  key: (id) => {
    waitKey = id;
    render();
  },
  keydef: () => {
    save.set.keys = { ...Input.DEF };
    waitKey = "";
    applySet();
    store();
    render();
  },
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
    if (ENDINGS[mission.id]) play(mission.id as SceneId, () => show("ending"));
    else show("ending");
  },
  lang: (id) => {
    save.set.lang = (id || "ja") as Lang;
    applySet();
    store();
    render();
  },
  replay: (id) => {
    if (id === "open") {
      afterFilm = null;
      show("film");
    } else play(id as SceneId, () => show("records"));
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
    if (screen === "play") {
      ui.innerHTML = `<div class="sheet mid"><h2>操作</h2>${help()}${btn("unhelp", "戻る", "go")}</div>`;
      return;
    }
    back = screen;
    show("help");
  },
  unhelp: () => render(),
  back: () => show(back === "help" ? "title" : back),
  trial: () => show("trial"),
  again: () => {
    show("town");
    ui.innerHTML = `<div class="sheet mid"><h2>最初の冬から</h2><p>物語は、最初の依頼まで戻ります。機体、部品、所持金、評価、記録は残ります。</p><p>街の人は、あなたのしたことを覚えていません。</p><div class="row">${btn("lap", "始める", "red")}${btn("town", "やめる")}</div></div>`;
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
  reset: () => {
    ui.querySelector(".menu")!.innerHTML =
      `<p>進行と機体をすべて消します。</p>${btn("wipe", "消してはじめる", "red")}${btn("title", "やめる")}`;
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
  brief: (id) => {
    mission = MISSIONS.find((m) => m.id === id)!;
    show("brief");
  },
  tobrief: () => show("brief"),
  garage: () => {
    back = screen === "brief" ? "brief" : "town";
    show("garage");
  },
  pick: (id) => {
    pick = id;
    garage();
    ui.querySelector<HTMLElement>(`.parts [data-id="${id}"]`)?.focus({ preventScroll: true });
  },
  slot: (id) => {
    slot = id as Slot;
    pick = "";
    const p = ui.querySelector(".parts");
    if (p) p.scrollTop = 0;
    garage();
  },
  equip: (id) => {
    const was = { ...save.lo };
    save.lo[slot] = id;
    town.swap(slot, was, save.lo);
    store();
    garage();
  },
  buy: (id) => {
    const p = LISTS[slot].find((x) => x.id === id)!;
    if (save.money < p.price) return;
    const bt = ui.querySelector<HTMLElement>(`[data-act=buy][data-id=${id}]`);
    if (bt && !bt.dataset.sure) {
      ui.querySelectorAll<HTMLElement>("[data-sure]").forEach((e) => {
        delete e.dataset.sure;
        e.classList.remove("red");
        e.textContent = yen(LISTS[slot].find((x) => x.id === e.dataset.id)!.price) + "で買う";
      });
      bt.dataset.sure = "1";
      bt.classList.add("red");
      bt.textContent = "押して確定";
      return;
    }
    save.money -= p.price;
    save.own.push(id);
    const was = { ...save.lo };
    save.lo[slot] = id;
    town.swap(slot, was, save.lo);
    store();
    snd.play("ok");
    garage();
  },
  paint: (id) => {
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
ui.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!b) return;
  snd.unlock();
  snd.play("ui");
  ACT[b.dataset.act!]?.(b.dataset.id || "");
});
ui.addEventListener("change", (e) => {
  const i = e.target as HTMLInputElement,
    cd = i.dataset.cond;
  if (cd) {
    save.cond = save.cond.filter((c) => c !== cd);
    if (i.checked) save.cond.push(cd);
    store();
    $("#pay").textContent = $("#pay2").textContent = yen(payOf(mission));
    return;
  }
  const k = i.dataset.set;
  if (k !== "auto" && k !== "calm" && k !== "easy" && k !== "lite" && k !== "vibe" && k !== "mute")
    return;
  save.set[k] = i.checked;
  applySet();
  store();
  if (k === "mute") snd.mute(i.checked);
  if (game) {
    game.autoFire = save.set.auto;
    game.calm = save.set.calm;
  }
});
// 割り当て待ちの間は、押されたキーをそのまま受け取る。使用中のキーとは入れ替える
addEventListener(
  "keydown",
  (e) => {
    if (!waitKey || screen !== "keys") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code !== "Escape" && !["KeyP", "KeyM", "Enter", "F5", "F11", "F12"].includes(e.code)) {
      const k = { ...inp.bind },
        o = Object.keys(k).find((a) => k[a] === e.code);
      if (o) k[o] = k[waitKey];
      k[waitKey] = e.code;
      save.set.keys = k;
      applySet();
      store();
      snd.play("ok");
    }
    waitKey = "";
    render();
  },
  true,
);
ui.addEventListener("input", (e) => {
  const i = e.target as HTMLInputElement,
    k = i.dataset.vol as "bgm" | "sfx" | undefined;
  if (!k) return;
  save.set[k] = +i.value;
  (i.nextElementSibling as HTMLElement).textContent = i.value;
  applySet();
  store();
  if (k === "sfx") snd.play("rifle");
});
// コントローラーでの画面操作。向いた方向で一番近いものへ移る
const items = () =>
  [...ui.querySelectorAll<HTMLElement>("button:not(:disabled),input,summary")].filter(
    (e) => e.offsetParent,
  );
inp.onNav = (x, y) => {
  const l = items(),
    c = document.activeElement as HTMLElement;
  if (!l.length) return;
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
  ACT.use("");
});
sayEl.addEventListener("click", () => ACT.use(""));
quick.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!b || screen !== "town") return;
  snd.unlock();
  snd.play("ui");
  ACT[b.dataset.act!]("");
});
inp.onUse = () => {
  if (screen === "town") ACT.use("");
};
inp.onTap = (x, y) => {
  if (screen !== "town") return;
  if (talk) {
    ACT.use("");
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
  toastEl.innerHTML = `<small>実績</small><b>${n}</b>`;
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
    run,
  };
  let n = 0;
  for (const a of ACH)
    if (!save.ach.includes(a.id) && a.ok(c)) {
      save.ach.push(a.id);
      desk?.achieve?.(a.id);
      toasts.push(a.name);
      n++;
    }
  if (n) {
    store();
    if (!toastOn) nextToast();
  }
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
    $("#film").innerHTML = "";
    $("#film").style.background = "";
    if (f) f();
    else show("town");
  } else if (screen === "film") {
    film = null;
    mission = MISSIONS[0];
    $("#film").innerHTML = "";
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
for (const b of pad.querySelectorAll<HTMLElement>("[data-k]"))
  inp.bindButton(b, b.dataset.k as "r");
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
    const q = ui.querySelector<HTMLElement>("[data-act=back],[data-act=tobrief]");
    if (q) q.click();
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
    const [a, b, c, sx, sy] = PIN[e.dataset.pin!],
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
  if (n && actEl.dataset.k !== n.id + heard(n.id)) {
    actEl.dataset.k = n.id + heard(n.id);
    actEl.textContent =
      n.id === "mech"
        ? "乗る"
        : n.id === "bench" && heard("bench")
          ? "組む"
          : n.id === "board"
            ? "読む"
            : "話す";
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
        h2.fillText(tr(SPOT_NAME[g.id]), ex, ey + (Math.sin(a) > 0.3 ? -20 : 20));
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
    for (const [i, k] of (["r", "l", "b"] as const).entries()) {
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
    ui.innerHTML =
      '<div class="sheet mid"><h2>描画を始められません</h2><p>このブラウザでは WebGL2 が使えないようです。別のブラウザか、別の端末でお試しください。</p></div>';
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
    ui.textContent = "ゲームを起動できませんでした。";
  });
}
if (hot?.ready) hot.ready(boot);
else boot(hot?.data);
// 動作確認用の取っ手
(window as unknown as Record<string, unknown>).kaiiki = {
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
