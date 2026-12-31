import { spec } from "../../content/equipment";
import { COND, MISSIONS, OP, type Mission } from "../../content/missions";
import { ALIAS } from "../../content/names";
import { contract, pendingChoice, unlocked } from "../../game/missions/progress";
import { tr } from "../../i18n/i18n";
import type { Save } from "../../save/profile";
import { Sheet, credits } from "./Sheet";

const paper: Record<string, string> = {
  灰拾い組合: "kraft",
  北環熱源公社: "form",
  公社の担当者: "memo",
  食堂のトキ: "slip",
  ツグミ: "memo",
  記録番コヨミ: "ledger",
  差出人不明: "burnt",
  テオリア気象機構: "form",
};

interface BoardProps {
  save: Save;
  demo: boolean;
  complete: boolean;
  unread: number;
  brief: (mission: Mission) => void;
  trial: () => void;
  garage: () => void;
  records: () => void;
  town: () => void;
}
export function Board({
  save,
  demo,
  complete,
  unread,
  brief,
  trial,
  garage,
  records,
  town,
}: BoardProps) {
  const missions = MISSIONS.filter((m) => unlocked(m, save.done, demo)).toSorted(
    (a, b) => Number(save.done.includes(a.id)) - Number(save.done.includes(b.id)),
  );
  const buttons = (
    <div class="row">
      {complete && (
        <button class="go" style={{ flex: "1 1 100%" }} onClick={trial}>
          {tr("体験版は、ここまで")}
        </button>
      )}
      <button onClick={garage}>{tr("機体を組む")}</button>
      <button onClick={records}>{tr(unread > 0 ? `記録 新着${unread}` : "記録")}</button>
      <button onClick={town}>{tr("街に戻る")}</button>
    </div>
  );
  return (
    <Sheet variant="board" footer={buttons}>
      <header>
        <h2>{tr("依頼一覧")}</h2>
        <b class="money">
          {credits(save.money)}
          <small>{tr("クレジット")}</small>
        </b>
      </header>
      <ul class="jobs">
        {missions.map((m) => {
          const done = save.done.includes(m.id);
          return (
            <li key={m.id}>
              <button
                class={`note ${paper[m.client] ?? "kraft"} ${done ? "done" : ""}`}
                onClick={() => brief(m)}
              >
                <small class="from">{tr(m.client)}</small>
                <strong>{tr(m.title)}</strong>
                <span>{tr(m.place)}</span>
                <span class="pay">
                  {done ? (
                    <>
                      <b class="rk">{save.rank[m.id]}</b>
                      {tr(
                        `再受注 ${credits(m.pay * 0.4)}${save.best[m.id] ? ` 条件+${save.best[m.id]}%` : ""}`,
                      )}
                    </>
                  ) : (
                    <b>{m.pay ? credits(m.pay) : tr("記載なし")}</b>
                  )}
                </span>
                <i aria-label={tr(`危険度${m.danger}`)}>
                  {Array.from({ length: m.danger }, (_, i) => (
                    <em key={i} />
                  ))}
                </i>
                {done && <u class="stamp">{tr("済")}</u>}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

interface BriefProps {
  mission: Mission;
  save: Save;
  condition: (id: string, checked: boolean) => void;
  sortie: () => void;
  garage: () => void;
  back: () => void;
}
export function Brief({ mission: m, save, condition, sortie, garage, back }: BriefProps) {
  const mech = spec(save.lo);
  const over = mech.weight > mech.load;
  const done = save.done.includes(m.id);
  const pay = credits(contract(m, save).pay);
  const buttons = (
    <div class="row sortie">
      {!over && (
        <button class="red" onClick={sortie}>
          {tr("出撃する")}
        </button>
      )}
      <button onClick={garage}>{tr("機体を組む")}</button>
      <button onClick={back}>{tr("戻る")}</button>
    </div>
  );
  return (
    <Sheet variant="board one" footer={buttons}>
      <div class={`paper ${paper[m.client] ?? "kraft"}`}>
        <small class="from">{tr(m.client)}</small>
        <h2>{tr(m.title)}</h2>
        <p class="goal">
          <b>{tr("達成条件")}</b>
          {tr(m.goal)}
        </p>
        <p class="big">
          <span>{tr("報酬")}</span>
          <b>{m.pay ? pay : tr("記載なし")}</b>
        </p>
        {!done && pendingChoice(m.id, save.done) && (
          <p class="either">{tr("これを果たすと、もう一方の依頼は受けられなくなります。")}</p>
        )}
        {m.brief.map((text) => (
          <p key={text}>{tr(text)}</p>
        ))}
        <p class="meta">
          {tr(`作戦名 ${OP[m.id]}`)}
          <br />
          {tr(`場所 ${m.place}${ALIAS[m.id] ? "(" + ALIAS[m.id] + ")" : ""}`)}
          <br />
          {tr(`時刻 ${m.time}`)}
        </p>
      </div>
      {done && (
        <details class="cond" open={save.cond.length > 0}>
          <summary>{tr("出撃条件を重ねる")}</summary>
          <p class="meta">
            {tr(
              `重ねるほど報酬が増え、記録の合計で塗装が増える。${save.best[m.id] ? `これまでの最高は+${save.best[m.id]}%` : ""}`,
            )}
          </p>
          <div class="set">
            {COND.map((c) => (
              <label key={c.id} for={`c-${c.id}`}>
                <input
                  type="checkbox"
                  id={`c-${c.id}`}
                  data-cond={c.id}
                  checked={save.cond.includes(c.id)}
                  onChange={(e) => condition(c.id, e.currentTarget.checked)}
                />
                <span>
                  <b>{tr(c.name)}</b>
                  {tr(` ${c.kanji} +${Math.round(c.bonus * 100)}%`)}
                  <br />
                  {tr(c.text)}
                </span>
              </label>
            ))}
          </div>
          <p class="meta">
            {tr("この条件の報酬 ")}
            <b>{pay}</b>
          </p>
        </details>
      )}
      {over && <p class="warn">{tr("積載量を超えています。機体を軽くしてください。")}</p>}
    </Sheet>
  );
}
