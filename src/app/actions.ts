import { spec, type Slot } from "../content/equipment";
import { RANGE, type Mission } from "../content/missions";
import { purchase } from "../game/equipment/purchase";
import { Hunt } from "../game/missions/hunt";
import { MX, MY } from "../game/town";
import { desk } from "../platform/desktop";
import type { SceneId } from "../ui/scenes";
import type { Session } from "./session";

export function createActions(app: Session) {
  return {
    keys: () => app.show("keys"),
    quit: () => desk?.quit(),
    full: () => {
      if (desk) {
        desk.full();
        setTimeout(() => {
          if (app.screen === "menu") app.render();
        }, 500);
        return;
      }
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => {});
      setTimeout(() => {
        if (app.screen === "menu") app.render();
      }, 400);
    },
    ending: () => {
      if (app.mission.id === "f1" || app.mission.id === "f2" || app.mission.id === "f3")
        app.play(app.mission.id, () => app.show("ending"));
      else app.show("ending");
    },
    replay: (id: SceneId | "open") => {
      if (id === "open") {
        app.afterFilm = null;
        app.show("film");
      } else app.play(id, () => app.show("records"));
    },
    town: () => app.show("town"),
    film: () => app.show("film"),
    menu: () => app.show("menu"),
    skip: () => app.skip(),
    range: () => {
      app.back = "town";
      app.mission = RANGE;
      app.sortie();
    },
    base: () => app.show("base"),
    records: () => app.show("records"),
    title: () => app.show("title"),
    help: () => {
      app.back = app.screen;
      app.show("help");
    },
    back: () => app.show(app.back === "help" ? "title" : app.back),
    trial: () => app.show("trial"),
    again: () => app.show("confirmLap"),
    lap: () => {
      app.save.past = app.completed();
      app.save.lap++;
      app.save.done = ["z2"];
      app.save.flag = [];
      app.save.heard = app.save.heard.filter(
        (k) => k.startsWith("tip:") && !k.startsWith("tip:film-"),
      );
      app.save.lost = 0;
      app.save.wear = 0.3;
      Hunt.from = 1;
      app.town.x = MX + 34;
      app.town.y = MY + 46;
      app.buildTown();
      app.recordProgress();
      app.show("town");
    },
    wipe: () => app.reset(),
    brief: (selected: Mission) => {
      app.mission = selected;
      app.show("brief");
    },
    condition: (id: string, checked: boolean) => {
      app.save.cond = app.save.cond.filter((c) => c !== id);
      if (checked) app.save.cond.push(id);
      app.store();
      app.render();
    },
    tobrief: () => app.show("brief"),
    garage: () => {
      app.back = app.screen === "brief" ? "brief" : "town";
      app.show("garage");
    },
    pick: (id: string) => {
      app.pick = id;
      app.render();
    },
    slot: (id: Slot) => {
      app.slot = id;
      app.pick = "";
      app.render();
    },
    equip: (id: string) => {
      const was = { ...app.save.lo };
      app.save.lo[app.slot] = id;
      app.town.swap(app.slot, was, app.save.lo);
      app.store();
      app.render();
    },
    buy: (id: string) => {
      const was = { ...app.save.lo };
      if (!purchase(app.save, app.slot, id)) return;
      app.town.swap(app.slot, was, app.save.lo);
      app.store();
      app.snd.play("ok");
      app.render();
    },
    paint: (id: string) => {
      app.save.paint = id;
      app.store();
      app.town.paint = app.coat();
      app.snd.play("hydro");
      app.render();
    },
    sortie: () => {
      Hunt.from = 1;
      app.show("launch");
      app.town.launch = 0.001;
      app.town.gate = 0;
    },
    retry: () => {
      app.snd.pause(false);
      document.body.classList.remove("paused");
      const s = spec(app.save.lo);
      if (s.weight > s.load) {
        app.show("brief");
        return;
      }
      app.sortie();
    },
    resume: () => app.pause(false),
    abort: () => {
      app.pause(false);
      const r = app.mission.type === "range";
      app.leave();
      if (r) {
        app.back = "town";
        app.show("garage");
      } else app.show("town");
    },
  };
}
