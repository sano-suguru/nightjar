import { h, render as mount } from "preact";

import { earnedAchievements, type AchCtx } from "../content/ach";
import { PAINT, spec, type Slot } from "../content/equipment";
import { OP, MISSIONS, type Mission } from "../content/missions";
import { ALIAS } from "../content/names";
import { RECORDS } from "../content/story";
import { Game } from "../game/game";
import { TRIAL, contract } from "../game/missions/progress";
import { settleMission, type Report } from "../game/missions/settlement";
import { Town, MX, MY } from "../game/town";
import { tr, lang } from "../i18n/i18n";
import { Sound } from "../platform/audio";
import { desk } from "../platform/desktop";
import { Input } from "../platform/input";
import { DEFAULT_KEYS } from "../platform/keys";
import type { Display } from "../render/display";
import { fresh, type Settings } from "../save/profile";
import { openSave, webStorage } from "../save/storage";
import { element } from "../ui/elements";
import { Film } from "../ui/film";
import { Hud } from "../ui/hud";
import { selectLanguage } from "../ui/language";
import { Scene, type SceneId } from "../ui/scenes";
import { touchControls } from "../ui/touch";
import { createActions } from "./actions";
import { Dialogue } from "./dialogue";
import { createNotifications } from "./notifications";
import { Screens } from "./Screens";
import { TownOverlay } from "./townOverlay";
import { Tutorial } from "./tutorial";

type Screen =
  | "title"
  | "film"
  | "town"
  | "launch"
  | "menu"
  | "confirmLap"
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

const getElement = (selector: string) => element(selector, HTMLElement);

const defaults = () =>
  fresh(navigator.language || "ja", matchMedia("(prefers-reduced-motion:reduce)").matches);

const IN_TOWN: Screen[] = [
  "town",
  "launch",
  "menu",
  "confirmLap",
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

const FIRST: Record<string, SceneId> = { m4: "azuma", m5: "owl" };

export class Session {
  readonly demo = document.documentElement.hasAttribute("data-demo");
  readonly saves = openSave(desk ?? webStorage(() => window.localStorage, this.demo), defaults());
  readonly ui = getElement("#ui");
  readonly hudEl = element("#hud", HTMLCanvasElement);
  readonly view = element("#gl", HTMLCanvasElement);
  readonly pad = getElement("#pad");
  readonly touch = touchControls(this.pad);
  readonly snd = new Sound();
  readonly inp = new Input(this.hudEl);
  readonly hud = new Hud(this.hudEl);
  readonly town = new Town(this.snd);
  private readonly filmEl = getElement("#film");
  private readonly placeEl = getElement("#place");
  readonly actEl = element("#act", HTMLButtonElement);
  readonly quick = getElement("#quick");

  readonly dialogue = new Dialogue(this);
  readonly notices = createNotifications(this);
  readonly actions = createActions(this);
  readonly overlay = new TownOverlay();
  readonly tutorial = new Tutorial(this.pad);
  save = this.saves.active;
  film: Film | null = null;
  scene: Scene | null = null;
  private wantScene: SceneId | null = null;
  afterFilm: (() => void) | null = null;
  inTown = false;
  display: Display | null = null;
  game: Game | null = null;
  screen: Screen = "title";
  mission: Mission = MISSIONS[0];
  slot: Slot = "right";
  paused = false;
  last: Report | null = null;
  back: Screen = "title";
  pick = "";
  drawing: "ready" | "interrupted" | "stalled" = "ready";
  acc = 0;
  needsFrame = true;

  store() {
    this.saves
      .write(this.save)
      .catch(() =>
        this.notices.save("保存できませんでした。空き容量と保存の設定を確認してください。"),
      );
  }

  completed() {
    return [...new Set([...this.save.past, ...this.save.done])];
  }

  records() {
    const completed = new Set([...this.save.past, ...this.save.done]);
    return RECORDS.filter(({ need }) =>
      (need.match(/[a-z]\d/g) ?? []).every((id) => completed.has(id)),
    );
  }

  total() {
    return Object.values(this.save.best).reduce((a, b) => a + b, 0);
  }

  coat() {
    return (PAINT.find((p) => p.id === this.save.paint && p.need <= this.total()) || PAINT[0]).c;
  }

  trialComplete() {
    return this.demo && TRIAL.every((x) => this.save.done.includes(x));
  }

  recordProgress(run?: AchCtx["run"]) {
    const c: AchCtx = {
      done: this.completed(),
      flag: this.save.flag,
      rank: this.save.rank,
      best: this.save.best,
      total: this.total(),
      read: this.save.read,
      recs: RECORDS.length,
      heard: this.save.heard,
      ...(run && { run }),
    };
    const earned = earnedAchievements(c, this.save.ach);

    for (const a of earned) {
      this.save.ach.push(a.id);
      desk?.achieve(a.id);
    }
    this.store();
    if (earned.length) this.notices.achievements(earned.map((a) => a.name));
  }

  show(s: Screen) {
    this.screen = s;
    this.paused = false;
    this.inp.active = s === "play" || s === "town";
    const tw = IN_TOWN.includes(s) && !(s === "help" && this.back === "title");
    if (tw && !this.inTown) this.buildTown();
    this.inTown = tw;
    this.snd.prepare(
      s === "film" || s === "launch" || s === "play" ? "mission" : tw ? "town" : "menu",
    );
    this.dialogue.close();
    this.scene = null;
    mount(null, this.filmEl);
    if (s === "film") {
      if (this.wantScene) {
        this.film = null;
        this.scene = new Scene(
          this.filmEl,
          this.snd,
          spec(this.save.lo),
          this.wantScene,
          this.coat(),
          this.save.flag,
        );
        this.wantScene = null;
      } else this.film = new Film(this.filmEl, this.snd, spec(this.save.lo));
    } else {
      this.film = null;
      this.filmEl.style.background = "";
    }
    if (s === "town") this.town.halt();
    if (s !== "play") {
      this.snd.music(
        s === "film" && this.scene && this.scene.id.length > 2 ? "field" : tw ? "town" : "title",
      );
      this.snd.ambience(tw ? "town" : "wind");
    }
    this.inp.clear();
    document.body.dataset["s"] = s;
    this.hudEl.style.pointerEvents = s === "play" || s === "town" ? "auto" : "none";
    if (s !== "play") {
      this.hud.clear();
      this.snd.boost(0);
      this.snd.level = 0;
    }
    this.render();
    const f = this.ui.querySelector<HTMLElement>("h1,h2");
    if (f && s !== "title") {
      f.tabIndex = -1;
      f.focus({ preventScroll: true });
    }
    this.ui.scrollTop = 0;
  }

  buildTown() {
    this.town.lost = this.save.lost;
    this.town.flags = this.save.flag;
    this.town.paint = this.coat();
    this.town.build(this.save.done, this.save.lo);
    this.dialogue.refresh();
  }

  readonly updateSettings = (changes: Partial<Settings>): void => {
    if (changes.lite !== undefined && changes.lite !== this.save.set.lite) {
      this.display?.configure(changes.lite, this.inp.touch);
      this.needsFrame = true;
    }
    Object.assign(this.save.set, changes);
    this.applySettings();
    this.store();
    if (changes.mute !== undefined) this.snd.mute(changes.mute);
    if (changes.sfx !== undefined) this.snd.play("rifle");
    if (this.game) {
      this.game.autoFire = this.save.set.auto;
      this.game.calm = this.save.set.calm;
    }
    this.render();
  };

  render(): void {
    const records = this.screen === "records" || this.screen === "base" ? this.records() : [];
    mount(h(Screens, { app: this, records }), this.ui);
    if (this.screen === "records" && this.save.read !== records.length) {
      this.save.read = records.length;
      this.recordProgress();
    }
  }

  applySettings() {
    if (lang !== this.save.set.lang) {
      selectLanguage(this.save.set.lang);
      this.tutorial.hide();
      delete this.actEl.dataset["k"];
    }
    this.inp.bind = { ...DEFAULT_KEYS, ...this.save.set.keys };
    this.inp.vibe = this.save.set.vibe;
    this.snd.volume(this.save.set.bgm / 10, this.save.set.sfx / 10);
  }

  sortie() {
    this.snd.ambience(this.mission.map === "mill" ? "town" : "wind");
    this.snd.music("field");
    this.game = new Game(
      this.mission,
      this.mission.type === "range" && this.pick
        ? { ...this.save.lo, [this.slot]: this.pick }
        : { ...this.save.lo },
      this.snd,
      this.inp,
      this.save.flag,
      contract(this.mission, this.save).conditions,
      this.coat(),
    );
    this.game.autoFire = this.save.set.auto;
    this.game.calm = this.save.set.calm;
    this.game.easy = this.save.set.easy;
    this.acc = 0;
    this.show("play");
    if (this.drawing !== "ready") this.pause(true);
    const pl = this.placeEl;
    mount(
      [
        h("i", null, tr(OP[this.mission.id] ?? "")),
        tr(this.mission.place),
        h("small", null, ALIAS[this.mission.id]),
      ],
      pl,
    );
    pl.classList.remove("on");
    /* 再描画を確定し、地名のアニメーションを再開する */ pl.getBoundingClientRect();
    pl.classList.add("on");
    this.mode();
  }

  finish() {
    if (this.mission.type === "range") {
      this.leave();
      this.back = "town";
      this.show("garage");
      return;
    }
    const g = this.game;
    if (!g?.result) return;
    const res = g.result;
    this.last = settleMission(this.save, this.mission, res, {
      maxHp: g.p.max,
      kits: g.p.kits,
      special: g.alt,
      log: g.log,
    });
    this.town.lost = this.save.lost;

    if (res.win) this.snd.play("ok");
    const run = {
      id: this.mission.id,
      win: res.win,
      dmg: res.dmg,
      time: res.time,
      kits: g.p.kits,
      press: g.pressed,
      easy: this.save.set.easy,
      clean: g.alt ? g.alt.alarms + g.alt.lost === 0 : false,
    };
    this.leave();
    this.show("result");
    this.recordProgress(run);
  }

  leave() {
    this.game = null;
    this.town.x = MX + 34;
    this.town.y = MY + 46;
    this.town.repair(this.save.wear);
  }

  pause(v: boolean) {
    if (this.screen !== "play" || !this.game || this.game.result) return;
    this.paused = v;
    if (v) this.tutorial.hide();
    this.inp.clear();
    this.inp.active = !v;
    this.snd.pause(v);
    this.hudEl.style.pointerEvents = v ? "none" : "auto";
    document.body.classList.toggle("paused", v);
    this.render();
  }

  mode() {
    this.needsFrame = true;
    document.body.classList.toggle("touch", this.inp.touch);
    if (this.game && this.inp.touch) this.touch.show(this.game);
    if (this.screen === "help" || this.screen === "menu" || (this.screen === "play" && this.paused))
      this.render();
  }

  play(id: SceneId, then: () => void) {
    this.wantScene = id;
    this.afterFilm = then;
    this.show("film");
  }

  skip() {
    if (this.screen === "film" && this.scene) {
      const f = this.afterFilm;
      this.scene = null;
      this.afterFilm = null;
      mount(null, this.filmEl);
      this.filmEl.style.background = "";
      if (f) f();
      else this.show("town");
    } else if (this.screen === "film") {
      this.film = null;
      this.mission = MISSIONS[0];
      mount(null, this.filmEl);
      if (this.save.done.length) this.show("town");
      else this.sortie();
    } else if (this.screen === "launch") {
      this.town.launch = 0;
      this.town.gate = 0;
      const c = FIRST[this.mission.id];
      if (
        c &&
        !this.save.done.includes(this.mission.id) &&
        !this.save.heard.includes("tip:film-" + c)
      ) {
        this.save.heard.push("tip:film-" + c);
        this.store();
        this.play(c, () => this.sortie());
      } else this.sortie();
    }
  }

  reset() {
    const { set } = this.save;
    this.save = defaults();
    this.save.set = set;
    this.applySettings();
    this.store();
    this.town.x = MX + 34;
    this.town.y = MY + 46;
    this.show("film");
  }
}
