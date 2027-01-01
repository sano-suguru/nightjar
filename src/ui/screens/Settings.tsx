import { Fragment } from "preact";
import { useState, useLayoutEffect } from "preact/hooks";

import { tr, type Lang } from "../../i18n/i18n";
import {
  assignKey,
  canBind,
  DEFAULT_KEYS,
  directions,
  keyName,
  KEYS,
  type Bindings,
  type Control,
} from "../../platform/keys";
import type { Settings } from "../../save/profile";
import { Sheet } from "./Sheet";

const toggles = [
  ["auto", "右腕の自動射撃(タッチ操作時)"],
  ["calm", "画面の揺れを抑える"],
  ["easy", "受ける損傷を減らす"],
  ["lite", "描画を軽くする"],
  ["vibe", "コントローラーの振動"],
  ["mute", "音を消す"],
] as const;
const volume = [
  ["bgm", "曲"],
  ["sfx", "効果音"],
] as const;

interface Preferences {
  settings: Settings;
  touch: boolean;
  onChange: (changes: Partial<Settings>) => void;
}
function Options({ settings, touch, onChange }: Preferences) {
  return (
    <div class="set">
      {toggles.map(
        ([key, label]) =>
          (key !== "auto" || touch) && (
            <label key={key} for={`s-${key}`}>
              <input
                type="checkbox"
                id={`s-${key}`}
                checked={settings[key]}
                onChange={(e) => onChange({ [key]: e.currentTarget.checked })}
              />
              <span>{tr(label)}</span>
            </label>
          ),
      )}
      {volume.map(([key, label]) => (
        <label key={key} class="vol" for={`s-${key}`}>
          <span>{tr(label)}</span>
          <input
            type="range"
            id={`s-${key}`}
            min="0"
            max="10"
            step="1"
            value={settings[key]}
            onInput={(e) => onChange({ [key]: e.currentTarget.valueAsNumber })}
          />
          <b>{settings[key]}</b>
        </label>
      ))}
    </div>
  );
}

const languages = [
  ["ja", "日本語"],
  ["en", "English"],
  ["zh", "简体中文"],
] as const;
export function Languages({ current, change }: { current: Lang; change: (value: Lang) => void }) {
  return (
    <>
      {languages.map(
        ([id, name]) =>
          id !== current && (
            <button key={id} translate={false} onClick={() => change(id)}>
              {name}
            </button>
          ),
      )}
    </>
  );
}

interface MenuProps extends Preferences {
  town: () => void;
  records: () => void;
  help: () => void;
  keys: () => void;
  title: () => void;
  quit: (() => void) | undefined;
  fullscreen: boolean | null;
  toggleFullscreen: () => void;
}
export function Menu(props: MenuProps) {
  return (
    <div class="sheet mid">
      <h2>{tr("ナイトジャー")}</h2>
      <Options {...props} />
      <button class="go" onClick={props.town}>
        {tr("街に戻る")}
      </button>
      <div class="two">
        <button onClick={props.records}>{tr("記録")}</button>
        <button onClick={props.help}>{tr("操作")}</button>
        <Languages current={props.settings.lang} change={(lang) => props.onChange({ lang })} />
        {!props.touch && <button onClick={props.keys}>{tr("キーを変える")}</button>}
        {props.fullscreen !== null && (
          <button onClick={props.toggleFullscreen}>
            {tr(props.fullscreen ? "全画面をやめる" : "全画面にする")}
          </button>
        )}
        <button onClick={props.title}>{tr("表題へ")}</button>
        {props.quit && <button onClick={props.quit}>{tr("ゲームを終わる")}</button>}
      </div>
    </div>
  );
}

interface HelpProps extends Preferences {
  pad: boolean;
  body: string;
}
function Controls({ settings, pad, touch, body }: HelpProps) {
  const bind = settings.keys;
  const repair = `装甲を${body === "kagami" ? 5 : 4}割回復(3回まで)`;
  const rows: [string, string][] = pad
    ? [
        ["左スティック", "移動"],
        ["右スティック", "照準。倒さなければ近い敵へ自動で合う"],
        ["RT / LT", "右腕 / 左腕の武器"],
        ["RB", "肩の武器"],
        ["A", "短く押すと緊急回避、押し続けると高速移動。街では話す"],
        ["X", "リペア(3回まで)"],
        ["Start", "一時停止"],
      ]
    : touch
      ? [
          ["画面左をなぞる", "移動"],
          ["ブースト", "短く押すと緊急回避、押し続けると高速移動"],
          ["右腕 / 左腕 / 肩", "攻撃。照準は近い敵へ自動で合う"],
          ["リペア", repair],
        ]
      : [
          [directions.map((k) => keyName(bind[k])).join(" "), "移動"],
          ["マウス", "照準。敵の近くに置くと追尾"],
          ["左 / 右クリック", `右腕 / 左腕の武器(左腕は${keyName(bind.melee)}でも)`],
          [keyName(bind.back), "肩の武器"],
          [keyName(bind.dash), "短く押すと緊急回避、押し続けると高速移動"],
          [keyName(bind.fix), repair],
          ["Esc / M", "一時停止 / 消音"],
        ];
  return (
    <dl class="keys">
      {rows.map(([key, label]) => (
        <Fragment key={label}>
          <dt>{tr(key)}</dt>
          <dd>{tr(label)}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

export function Help(props: HelpProps & { back: () => void }) {
  return (
    <Sheet
      footer={
        <button class="go" onClick={props.back}>
          {tr("戻る")}
        </button>
      }
    >
      <h2>{tr("操作")}</h2>
      <Controls {...props} />
      <Options {...props} />
      <h3>{tr("戦い方")}</h3>
      <ul>
        <li>
          {tr(
            "撃ち続けると敵の衝撃がたまり、満ちるとブレイクします。ブレイク中は損傷が1.6倍です。",
          )}
        </li>
        <li>
          {tr(
            "炉はブーストと光学兵器で減ります。使い切るとオーバーヒートし、半分戻るまでブーストできません。",
          )}
        </li>
        <li>{tr("赤く光る熱の漏れ口に立つと、炉の戻りが2倍になります。")}</li>
        <li>{tr("建物は壊せます。壁越しの狙撃機には、榴弾か垂直誘導弾が効きます。")}</li>
      </ul>
    </Sheet>
  );
}

interface PauseProps extends HelpProps {
  interrupted: boolean;
  showWarning: boolean;
  objective: string;
  resume: () => void;
  retry: () => void;
  abort: () => void;
}
export function Pause(props: PauseProps) {
  const [help, setHelp] = useState(false);
  if (help)
    return (
      <div class="sheet mid">
        <h2>{tr("操作")}</h2>
        <Controls {...props} />
        <button class="go" onClick={() => setHelp(false)}>
          {tr("戻る")}
        </button>
      </div>
    );
  return (
    <div class="sheet mid">
      <h2>{tr("一時停止")}</h2>
      {props.showWarning && (
        <p class="warn">
          {tr(
            "描画が途切れました。戻らないときは、ページを開き直してください。任務の達成状況と機体は保存されています。",
          )}
        </p>
      )}
      <p>{tr(props.objective)}</p>
      <Options {...props} />
      <button class="go" disabled={props.interrupted} onClick={props.resume}>
        {tr("戦闘に戻る")}
      </button>
      <button onClick={() => setHelp(true)}>{tr("操作を見る")}</button>
      <button disabled={props.interrupted} onClick={props.retry}>
        {tr("最初からやり直す")}
      </button>
      <button onClick={props.abort}>{tr("依頼を破棄して戻る")}</button>
    </div>
  );
}

interface KeysProps {
  bind: Bindings;
  change: (keys: Bindings) => void;
  back: () => void;
}
export function KeySettings({ bind, change, back }: KeysProps) {
  const [waiting, setWaiting] = useState<Control | null>(null);
  useLayoutEffect(() => {
    if (!waiting) return undefined;
    const handle = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (canBind(e.code)) change(assignKey(bind, waiting, e.code));
      setWaiting(null);
    };
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  }, [bind, waiting, change]);
  return (
    <div class="sheet mid">
      <h2>{tr("キーを変える")}</h2>
      <p class="meta">{tr("変えたい操作を選び、新しいキーを押す。Escでやめる。")}</p>
      <div class="keyset">
        {KEYS.map(([id, label]) => (
          <button key={id} class={id === waiting ? "go" : ""} onClick={() => setWaiting(id)}>
            <span>{tr(label)}</span>
            <b>{tr(id === waiting ? "キーを押す" : keyName(bind[id]))}</b>
          </button>
        ))}
      </div>
      <div class="row">
        <button
          onClick={() => {
            setWaiting(null);
            change({ ...DEFAULT_KEYS });
          }}
        >
          {tr("元に戻す")}
        </button>
        <button class="go" onClick={back}>
          {tr("戻る")}
        </button>
      </div>
    </div>
  );
}
