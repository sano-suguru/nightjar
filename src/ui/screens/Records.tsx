import { ACH } from "../../content/ach";
import { ENDINGS, TAIL, RECORDS } from "../../content/story";
import { tr } from "../../i18n/i18n";
import { SCENE_NAME, type SceneId } from "../scenes";
import { Sheet } from "./Sheet";

const clips = [
  ["azuma", "m4"],
  ["owl", "m5"],
  ["f1", "f1"],
  ["f2", "f2"],
  ["f3", "f3"],
] as const;

interface RecordsProps {
  items: typeof RECORDS;
  read: number;
  spared: boolean;
  achievements: string[];
  done: string[];
  replay: (id: SceneId | "open") => void;
  town: () => void;
}

export function Records({ items, read, spared, achievements, done, replay, town }: RecordsProps) {
  return (
    <Sheet
      footer={
        <button class="go" onClick={town}>
          {tr("街に戻る")}
        </button>
      }
    >
      <header>
        <h2>{tr("記録")}</h2>
        <b class="money">
          {items.length}
          <small>/ {RECORDS.length}</small>
        </b>
      </header>
      <div class="recs">
        {items.map((item, i) => (
          <details key={item.title} open={i >= read}>
            <summary>
              {tr(item.title)}
              {i >= read && <b class="new">{tr("新着")}</b>}
            </summary>
            <p>
              {tr(
                spared
                  ? item.text.replace("操縦席から見つかった", "塢の扉に挟んであった")
                  : item.text,
              )}
            </p>
          </details>
        ))}
      </div>
      <h3>{tr(`実績 ${achievements.length}/${ACH.length}`)}</h3>
      <ul class="ach">
        {ACH.map((a) => (
          <li key={a.id} class={achievements.includes(a.id) ? "on" : ""}>
            <b>{tr(a.name)}</b>
            <span>{tr(a.text)}</span>
          </li>
        ))}
      </ul>
      <h3>{tr("映像")}</h3>
      <div class="two">
        <button onClick={() => replay("open")}>{tr("夜鷹")}</button>
        {clips.map(
          ([key, id]) =>
            done.includes(id) && (
              <button key={key} onClick={() => replay(key)}>
                {tr(SCENE_NAME[key])}
              </button>
            ),
        )}
      </div>
    </Sheet>
  );
}

interface EndingProps {
  id: string;
  done: string[];
  flags: string[];
  lap: number;
  town: () => void;
  again: () => void;
  replay: () => void;
}
const outcomes = ["r1", "r2", "q3", "k2", "spare", "kill", "mute", "voice"];
export function Ending({ id, done, flags, lap, town, again, replay }: EndingProps) {
  const ending = ENDINGS[id];
  if (!ending) throw new Error(`結末が見つかりません: ${id}`);
  const final =
    id === "f1" ? "ツグミはその日、管制の記録に一行だけ書いた。「晴れ」。" : ending.text[4];
  return (
    <Sheet variant="tell" footer={<button onClick={replay}>{tr("もう一度見る")}</button>}>
      <h2>{tr(ending.title)}</h2>
      {outcomes.map((key) => {
        const text = TAIL[id]?.[key];
        return text && (done.includes(key) || flags.includes(key)) && <p key={key}>{tr(text)}</p>;
      })}
      {final && <p>{tr(final)}</p>}
      <p class="meta">{tr("ナイトジャー 灰域残存 おわり")}</p>
      {lap < 2 && (
        <p class="meta">{tr("最初の冬から、もう一度始められます。機体と部品は残ります。")}</p>
      )}
      <button class="go" onClick={town}>
        {tr("街に戻る")}
      </button>
      <button onClick={again}>{tr("もう一度、最初の冬から")}</button>
    </Sheet>
  );
}

export function ConfirmLap({ start, cancel }: { start: () => void; cancel: () => void }) {
  return (
    <div class="sheet mid">
      <h2>{tr("最初の冬から")}</h2>
      <p>{tr("物語は、最初の依頼まで戻ります。機体、部品、所持金、評価、記録は残ります。")}</p>
      <p>{tr("街の人は、あなたのしたことを覚えていません。")}</p>
      <div class="row">
        <button class="red" onClick={start}>
          {tr("始める")}
        </button>
        <button onClick={cancel}>{tr("やめる")}</button>
      </div>
    </div>
  );
}
export function Trial({
  town,
  title,
  quit,
}: {
  town: () => void;
  title: () => void;
  quit: (() => void) | undefined;
}) {
  return (
    <div class="sheet mid">
      <h2>{tr("体験版は、ここまで")}</h2>
      <p>{tr("この先で、ヨダカは凍った故郷へ向かいます。街の下を、長いものが泳いでいます。")}</p>
      <p>{tr("製品版には、18の任務と3つの結末があります。")}</p>
      <p class="meta">{tr("ここまでの記録は、製品版でそのまま続けられます。")}</p>
      <button class="go" onClick={town}>
        {tr("街に戻る")}
      </button>
      <button onClick={title}>{tr("表題へ")}</button>
      {quit && <button onClick={quit}>{tr("ゲームを終わる")}</button>}
    </div>
  );
}
