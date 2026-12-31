import { useState } from "preact/hooks";

import { LISTS, PAINT, SLOTS, TRAIT, spec, type Spec, type Slot } from "../../content/equipment";
import { ALIAS } from "../../content/names";
import { tr } from "../../i18n/i18n";
import type { Save } from "../../save/profile";
import { credits } from "./Sheet";

interface HatchProps {
  wear: number;
  paint: string;
  total: number;
  cleared: boolean;
  base: () => void;
  again: () => void;
  range: () => void;
  garage: () => void;
  town: () => void;
  onPaint: (id: string) => void;
}
const rgb = (color: number[]) => `rgb(${color.map((v) => Math.trunc(v * 235)).join(",")})`;

export function Hatch(props: HatchProps) {
  const description =
    props.wear > 0.55
      ? "装甲の継ぎ目から、まだ煙が細く出ている。"
      : props.wear > 0.25
        ? "新しい傷がいくつか増えている。動くのに支障はない。"
        : "傷はあらかた塞がっている。";
  return (
    <div class="sheet mid">
      <h2>{tr("夜鳥三番機")}</h2>
      <p>{tr(description)}</p>
      <button class="go" onClick={props.base}>
        {tr("依頼を選んで出撃する")}
      </button>
      {props.cleared && <button onClick={props.again}>{tr("もう一度、最初の冬から")}</button>}
      <button onClick={props.range}>{tr("試し撃ちをする")}</button>
      <button onClick={props.garage}>{tr("部品を替える")}</button>
      <h3>{tr("塗装")}</h3>
      <div class="row paint">
        {PAINT.map((p) =>
          props.total >= p.need ? (
            <button
              key={p.id}
              aria-pressed={props.paint === p.id}
              onClick={() => props.onPaint(p.id)}
            >
              <i style={{ background: rgb(p.c[0]), borderColor: rgb(p.c[1]) }} />
              {tr(p.name)}
            </button>
          ) : (
            <button key={p.id} disabled>
              {tr(`条件の合計 +${p.need}%`)}
            </button>
          ),
        )}
      </div>
      <button onClick={props.town}>{tr("降りる")}</button>
    </div>
  );
}

const width = (v: number, max: number) => `${Math.min(100, (v / max) * 100)}%`;
function Stat({
  name,
  value,
  max,
  load = false,
}: {
  name: string;
  value: number;
  max: number;
  load?: boolean;
}) {
  return (
    <div class={load && value > max ? "stat over" : "stat"}>
      <span>{tr(name)}</span>
      <b>{load ? `${value}/${max}` : credits(value)}</b>
      <u style={{ "--v": width(value, max) }} />
    </div>
  );
}

function facts(slot: Slot, current: Spec, next: Spec): [string, number, number, number][] {
  if (slot === "body")
    return [
      ["装甲", current.body.ap, next.body.ap, 7000],
      ["安定", current.body.poise, next.body.poise, 700],
      ["重量", current.body.w, next.body.w, 60],
    ];
  if (slot === "legs")
    return [
      ["装甲", current.legs.ap, next.legs.ap, 3500],
      ["積載", current.legs.load, next.legs.load, 220],
      ["速度", current.legs.speed, next.legs.speed, 200],
      ["回避", current.legs.dash, next.legs.dash, 740],
    ];
  if (slot === "gen")
    return [
      ["容量", current.gen.en, next.gen.en, 1600],
      ["回復", current.gen.regen, next.gen.regen, 560],
      ["重量", current.gen.w, next.gen.w, 20],
    ];
  const index = slot === "right" ? 0 : slot === "left" ? 1 : 2;
  const a = current.wp[index],
    b = next.wp[index];
  return [
    ["毎秒の威力", Math.round((a.dmg * a.n) / a.cd), Math.round((b.dmg * b.n) / b.cd), 420],
    ["一発", a.dmg * a.n, b.dmg * b.n, 1300],
    ["射程", a.range, b.range, 820],
    ["重量", a.w, b.w, 36],
  ];
}

interface BuyProps {
  price: number;
  money: number;
  buy: () => void;
}
function Buy({ price, money, buy }: BuyProps) {
  const [confirm, setConfirm] = useState(false);
  const can = money >= price;
  return (
    <button
      disabled={!can}
      class={confirm ? "go red" : can ? "go" : ""}
      onClick={() => (confirm ? buy() : setConfirm(true))}
    >
      {tr(
        confirm ? "押して確定" : can ? `${credits(price)}で買う` : `あと${credits(price - money)}`,
      )}
    </button>
  );
}

interface Props {
  save: Save;
  slot: Slot;
  pick: string;
  brief: boolean;
  onSlot: (slot: Slot) => void;
  onPick: (id: string) => void;
  equip: (id: string) => void;
  buy: (id: string) => void;
  range: () => void;
  town: () => void;
  back: () => void;
}

export function Garage({
  save,
  slot,
  pick,
  brief,
  onSlot,
  onPick,
  equip,
  buy,
  range,
  town,
  back,
}: Props) {
  const list = LISTS[slot],
    selected = list.find((p) => p.id === pick) ?? list.find((p) => p.id === save.lo[slot]);
  if (!selected) throw new Error(`装備が見つかりません: ${slot}`);
  const current = spec(save.lo);
  const next = spec({ ...save.lo, [slot]: selected.id });
  const trait = TRAIT[selected.id];
  return (
    <>
      <div class="pins">
        {SLOTS.map((s) => (
          <button
            key={s.id}
            data-pin={s.id}
            aria-pressed={s.id === slot}
            onClick={() => onSlot(s.id)}
          >
            {tr(s.name)}
          </button>
        ))}
      </div>
      <div class="sheet garage">
        <header>
          <h2>{tr("機体を組む")}</h2>
          <b class="money">
            {credits(save.money)}
            <small>{tr("クレジット")}</small>
          </b>
        </header>
        <div class="sum4">
          <Stat name="装甲" value={next.ap} max={10400} />
          <Stat name="速度" value={next.speed} max={220} />
          <Stat name="炉" value={next.en} max={1600} />
          <Stat
            name={next.weight > next.load ? "積載超過" : "積載"}
            value={next.weight}
            max={next.load}
            load
          />
        </div>
        <fieldset class="tabs" aria-label={tr("部位")}>
          {SLOTS.map((s) => (
            <button
              key={s.id}
              aria-pressed={s.id === slot}
              onClick={() => onSlot(s.id)}
              class={
                LISTS[s.id].some((p) => !save.own.includes(p.id) && p.price <= save.money)
                  ? "can"
                  : ""
              }
            >
              {tr(s.name)}
            </button>
          ))}
        </fieldset>
        <div key={slot} class="parts">
          {list.map((p) => {
            const owned = save.own.includes(p.id),
              equipped = p.id === save.lo[slot];
            return (
              <button
                key={p.id}
                aria-pressed={p.id === selected.id}
                onClick={() => onPick(p.id)}
                class={equipped ? "eq" : owned ? "own" : save.money >= p.price ? "" : "far"}
              >
                <b>
                  {tr(p.name)}
                  <small>{ALIAS[p.id]}</small>
                </b>
                <span>{tr(equipped ? "装備中" : owned ? "所持" : credits(p.price))}</span>
              </button>
            );
          })}
        </div>
        <div class="cmp">
          <p>{tr(selected.desc)}</p>
          {trait && <p class="trait">{tr(trait)}</p>}
          <div class="facts">
            {facts(slot, current, next).map(([name, old, value, max]) => {
              const delta = value - old;
              return (
                <div key={name}>
                  <span>{tr(name)}</span>
                  <b>{credits(value)}</b>
                  {delta !== 0 && (
                    <em class={delta > 0 !== (name === "重量") ? "up" : "dn"}>
                      {delta > 0 ? "+" : ""}
                      {credits(delta)}
                    </em>
                  )}
                  <u style={{ "--v": width(value, max), "--o": width(old, max) }} />
                </div>
              );
            })}
          </div>
        </div>
        <div class="row">
          {selected.id === save.lo[slot] ? (
            <span class="tag">{tr("装備中")}</span>
          ) : save.own.includes(selected.id) ? (
            <button class="go" onClick={() => equip(selected.id)}>
              {tr("装備する")}
            </button>
          ) : (
            <Buy
              key={selected.id}
              price={selected.price}
              money={save.money}
              buy={() => buy(selected.id)}
            />
          )}
          <button onClick={brief ? back : range}>
            {tr(brief ? "依頼内容へ戻る" : "試し撃ち")}
          </button>
          {!brief && <button onClick={town}>{tr("街に戻る")}</button>}
        </div>
      </div>
    </>
  );
}
