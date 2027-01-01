import { Hunt } from "../game/missions/hunt";
import { hasEnding } from "../game/missions/progress";
import { tr } from "../i18n/i18n";
import { desk } from "../platform/desktop";
import { Board, Brief } from "../ui/screens/Contracts";
import { Garage, Hatch } from "../ui/screens/Garage";
import { Records, Ending, Trial, ConfirmLap } from "../ui/screens/Records";
import { Results } from "../ui/screens/Results";
import { Menu, KeySettings, Help, Pause } from "../ui/screens/Settings";
import { Title } from "../ui/screens/Title";
import type { Session } from "./session";

export function Screens({
  app,
  records,
}: {
  app: Session;
  records: ReturnType<Session["records"]>;
}) {
  const { actions, save, inp, mission, slot, back, last, pick, updateSettings, demo } = app;
  const prefs = {
    settings: save.set,
    touch: inp.touch,
    pad: inp.pad,
    body: save.lo.body,
    onChange: updateSettings,
  };
  const quit = desk ? actions.quit : undefined;

  switch (app.screen) {
    case "play":
      return app.paused ? (
        <Pause
          {...prefs}
          objective={app.game?.objText ?? ""}
          interrupted={app.drawing !== "ready"}
          showWarning={app.drawing === "stalled"}
          resume={actions.resume}
          retry={actions.retry}
          abort={actions.abort}
        />
      ) : null;
    case "title":
      return (
        <Title
          demo={demo}
          continued={save.done.length > 0}
          language={save.set.lang}
          changeLanguage={(language) => updateSettings({ lang: language })}
          start={actions.film}
          resume={actions.town}
          wipe={actions.wipe}
          help={actions.help}
          quit={quit}
        />
      );
    case "help":
      return <Help {...prefs} back={actions.back} />;
    case "menu":
      return (
        <Menu
          {...prefs}
          town={actions.town}
          records={actions.records}
          help={actions.help}
          keys={actions.keys}
          title={actions.title}
          quit={quit}
          fullscreen={
            desk ? desk.isFull() : document.fullscreenEnabled ? !!document.fullscreenElement : null
          }
          toggleFullscreen={actions.full}
        />
      );
    case "keys":
      return (
        <KeySettings
          bind={inp.bind}
          back={actions.menu}
          change={(keys) => {
            updateSettings({ keys });
            app.snd.play("ok");
          }}
        />
      );
    case "film":
    case "launch":
      return (
        <div class="skip">
          <button onClick={actions.skip}>{tr("飛ばす")}</button>
        </div>
      );
    case "confirmLap":
      return <ConfirmLap start={actions.lap} cancel={actions.town} />;
    case "town":
      return null;
    case "hatch":
      return (
        <Hatch
          wear={save.wear}
          paint={save.paint}
          total={app.total()}
          cleared={hasEnding(save.done)}
          base={actions.base}
          again={actions.again}
          range={actions.range}
          garage={actions.garage}
          town={actions.town}
          onPaint={actions.paint}
        />
      );
    case "base":
      return (
        <Board
          save={save}
          demo={demo}
          complete={app.trialComplete()}
          unread={records.length - save.read}
          brief={actions.brief}
          trial={actions.trial}
          garage={actions.garage}
          records={actions.records}
          town={actions.town}
        />
      );
    case "records":
      return (
        <Records
          items={records}
          read={save.read}
          spared={save.flag.includes("spare")}
          achievements={save.ach}
          done={app.completed()}
          replay={actions.replay}
          town={actions.town}
        />
      );
    case "brief":
      return (
        <Brief
          mission={mission}
          save={save}
          condition={actions.condition}
          sortie={actions.sortie}
          garage={actions.garage}
          back={actions.base}
        />
      );
    case "garage":
      return (
        <Garage
          save={save}
          slot={slot}
          pick={pick}
          brief={back === "brief"}
          onSlot={actions.slot}
          onPick={actions.pick}
          equip={actions.equip}
          buy={actions.buy}
          range={actions.range}
          town={actions.town}
          back={actions.tobrief}
        />
      );
    case "trial":
      return <Trial town={actions.town} title={actions.title} quit={quit} />;
    case "result":
      return last ? (
        <Results
          report={last}
          mission={mission}
          easy={save.set.easy}
          complete={app.trialComplete()}
          checkpoint={mission.id === "f1" && Hunt.from > 1}
          difficulty={(easy) => updateSettings({ easy })}
          garage={actions.garage}
          base={actions.base}
          town={actions.town}
          trial={actions.trial}
          retry={actions.retry}
          ending={actions.ending}
        />
      ) : null;
    case "ending":
      return (
        <Ending
          id={mission.id}
          done={save.done}
          flags={save.flag}
          lap={save.lap}
          town={actions.town}
          again={actions.again}
          replay={actions.ending}
        />
      );
  }
}
