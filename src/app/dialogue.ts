import { h, render as mount } from "preact";

import type { Say } from "../content/folk";
import type { Spot } from "../game/town";
import { tr } from "../i18n/i18n";
import { element } from "../ui/elements";
import type { Session } from "./session";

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

export class Dialogue {
  readonly panel = element("#say", HTMLElement);
  private readonly unread = new Set<string>();
  private current: { lines: Say[]; index: number; spot: Spot } | null = null;

  constructor(private readonly app: Session) {}

  get active() {
    return this.current !== null;
  }

  refresh() {
    const { town, save, quick } = this.app;
    this.unread.clear();
    for (const { id } of town.spots) {
      const topic = town.talk(id);
      if (topic && !save.heard.includes(id + ":" + topic.need)) this.unread.add(id);
    }
    element("[data-act=base]", HTMLButtonElement, quick).classList.toggle(
      "new",
      this.unread.has("guild"),
    );
  }

  heard(id: string) {
    return !this.unread.has(id);
  }

  close() {
    this.current = null;
    this.panel.hidden = true;
  }

  private enter({ id }: Spot) {
    if (id === "guild") this.app.show("base");
    if (id === "bench") {
      this.app.back = "town";
      this.app.show("garage");
    }
    if (id === "arch") this.app.show("records");
  }

  use(spot: Spot) {
    const { app } = this;
    if (app.screen !== "town" || this.current) return;
    if (spot.id === "mech") {
      app.show("hatch");
      return;
    }
    const topic = app.town.talk(spot.id);
    if (!topic || (this.heard(spot.id) && ["guild", "bench", "arch"].includes(spot.id))) {
      this.enter(spot);
      return;
    }
    const key = spot.id + ":" + topic.need;
    if (!this.heard(spot.id)) {
      app.save.heard.push(key);
      this.refresh();
      app.store();
    }
    this.panel.classList.toggle("up", spot.id === "board");
    const lines = (app.demo && CUT[key]) || topic.lines;
    this.current = { lines, index: 0, spot };
    this.advance();
  }

  advance() {
    const t = this.current;
    if (!t) {
      const { near } = this.app.town;
      if (near) this.use(near);
      return;
    }
    const line = t.lines[t.index++];
    if (!line) {
      this.close();
      this.enter(t.spot);
      return;
    }
    const [speaker, words] = line;
    mount([h("b", null, tr(speaker)), h("p", null, tr(words))], this.panel);
    this.panel.hidden = false;
    this.app.snd.play("radio");
  }
}
