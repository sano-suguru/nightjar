import { useState } from "preact/hooks";

import { tr, type Lang } from "../../i18n/i18n";
import { Languages } from "./Settings";

interface Props {
  demo: boolean;
  continued: boolean;
  language: Lang;
  changeLanguage: (value: Lang) => void;
  start: () => void;
  resume: () => void;
  wipe: () => void;
  help: () => void;
  quit: (() => void) | undefined;
}

export function Title(props: Props) {
  const [reset, setReset] = useState(false);
  return (
    <>
      <div class="title">
        <h1>{tr("ナイトジャー")}</h1>
        <p class="yomi">{tr("灰域残存")}</p>
        {props.demo && <p class="trial">{tr("体験版")}</p>}
        <p>{tr("夜鷹が一羽、凍った街に残っている。")}</p>
      </div>
      <div class="menu">
        {reset ? (
          <>
            <p>{tr("進行と機体をすべて消します。")}</p>
            <button class="red" onClick={props.wipe}>
              {tr("消してはじめる")}
            </button>
            <button onClick={() => setReset(false)}>{tr("やめる")}</button>
          </>
        ) : (
          <>
            {props.continued ? (
              <>
                <button class="go" onClick={props.resume}>
                  {tr("続きから")}
                </button>
                <button onClick={() => setReset(true)}>{tr("最初から")}</button>
              </>
            ) : (
              <button class="go" onClick={props.start}>
                {tr("はじめる")}
              </button>
            )}
            <button onClick={props.help}>{tr("操作")}</button>
            <Languages current={props.language} change={props.changeLanguage} />
            {props.quit && <button onClick={props.quit}>{tr("ゲームを終わる")}</button>}
          </>
        )}
      </div>
    </>
  );
}
