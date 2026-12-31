import { bindControls } from "./app/controls";
import { start } from "./app/loop";
import { Session } from "./app/session";
import { FOLK } from "./content/folk";
import { MISSIONS, RANGE } from "./content/missions";
import { tr, missing } from "./i18n/i18n";

const app = new Session();
bindControls(app);
try {
  start(app);
} catch (error) {
  console.error(error);
  app.ui.textContent = tr("ゲームを起動できませんでした。");
}

if (import.meta.env.DEV) {
  const debug = {
    get game() {
      return app.game;
    },
    get save() {
      return app.save;
    },
    get R() {
      return app.display?.renderer;
    },
    inp: app.inp,
    missing,
    tr,
    show: app.show.bind(app),
    snd: app.snd,
    town: app.town,
    get film() {
      return app.film;
    },
    get scene() {
      return app.scene;
    },
    use: app.dialogue.use.bind(app.dialogue),
    FOLK,
    go(id: string) {
      const selected = id === "range" ? RANGE : MISSIONS.find((m) => m.id === id);
      if (!selected) throw new Error(`不明な任務: ${id}`);
      app.mission = selected;
      app.sortie();
    },
  };

  Object.assign(window, { kaiiki: debug });
}
