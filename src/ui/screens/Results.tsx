import { type Mission } from "../../content/missions";
import { ENDINGS } from "../../content/story";
import type { Report } from "../../game/missions/settlement";
import { tr } from "../../i18n/i18n";
import { Sheet, credits } from "./Sheet";

interface Props {
  report: Report;
  mission: Mission;
  easy: boolean;
  complete: boolean;
  checkpoint: boolean;
  difficulty: (easy: boolean) => void;
  garage: () => void;
  base: () => void;
  town: () => void;
  trial: () => void;
  retry: () => void;
  ending: () => void;
}

export function Results({
  report,
  mission: m,
  easy,
  complete,
  checkpoint,
  difficulty,
  garage,
  base,
  town,
  trial,
  retry,
  ending,
}: Props) {
  const { res, pay, net, fix, rank, penalty, score, next, first, log } = report;
  const { ammo } = res;
  const why = `${penalty.objective ? (penalty.sneak ? "見つかった" : "はぐれた人") + ` -${penalty.objective} / ` : ""}被弾 -${penalty.damage} / 時間 -${penalty.time} / 修理剤 -${penalty.repair}。`;
  const advice = ADVICE[m.id];
  const buttons = (
    <div class="row">
      {res.win ? (
        ENDINGS[m.id] ? (
          <button class="go" onClick={ending}>
            {tr("結末を見る")}
          </button>
        ) : (
          <button class="go" onClick={complete ? trial : town}>
            {tr("機体を降りる")}
          </button>
        )
      ) : (
        <button class="red" onClick={retry}>
          {tr(checkpoint ? "続きの場面から再出撃する" : "再出撃する")}
        </button>
      )}
      {!(res.win && complete) && (
        <>
          <button onClick={garage}>{tr("機体を組む")}</button>
          <button onClick={res.win ? base : town}>
            {tr(res.win ? "次の依頼へ" : "機体を降りる")}
          </button>
        </>
      )}
    </div>
  );
  return (
    <Sheet footer={buttons}>
      <h2>{tr(res.win ? "任務完了" : "任務失敗")}</h2>
      <p>{tr(res.reason)}</p>
      {res.win ? (
        <>
          <p class="rank">
            <b>{rank}</b>
            <span>
              {tr(
                res.time <= m.par ? "評価" : `評価 目安 ${Math.floor(m.par / 60)}分${m.par % 60}秒`,
              )}
              <br />
              {tr(why)}
              <br />
              <i>{tr(`評価点 ${score}`)}</i>
              {next && <i>{tr(`${next.rank}は${next.minimum}点から`)}</i>}
            </span>
          </p>
          {first &&
            (res.after ?? m.after).map((text) => (
              <p key={text} class="after">
                {tr(text)}
              </p>
            ))}
          <dl>
            <dt>{tr("報酬")}</dt>
            <dd>{credits(pay)}</dd>
            <dt>{tr("弾薬費")}</dt>
            <dd>
              {ammo ? "-" : ""}
              {credits(ammo)}
            </dd>
            <dt>{tr("修理費")}</dt>
            <dd>
              {fix ? "-" : ""}
              {credits(fix)}
            </dd>
            <dt class="sum">{tr("受取")}</dt>
            <dd class="sum">{credits(net)}</dd>
          </dl>
        </>
      ) : (
        <>
          <p>{tr("回収班が機体を引き揚げた。")}</p>
          {advice && <p class="after">{tr(advice)}</p>}
          <div class="set">
            <label for="s-easy">
              <input
                type="checkbox"
                id="s-easy"
                checked={easy}
                onChange={(e) => difficulty(e.currentTarget.checked)}
              />
              <span>{tr("受ける損傷を減らす")}</span>
            </label>
          </div>
          {pay > 0 && (
            <dl>
              <dt>{tr("残骸の買い取り")}</dt>
              <dd>{credits(pay)}</dd>
            </dl>
          )}
        </>
      )}
      {log.length > 0 && (
        <details class="cond log">
          <summary>{tr("無線を読み返す")}</summary>
          {log.map(([name, text], i) => (
            <p key={i}>
              <b>{name}</b>
              {text}
            </p>
          ))}
        </details>
      )}
      <p class="meta">
        {tr(`撃破 ${res.kills}機`)}
        <br />
        {tr(`所要 ${Math.floor(res.time / 60)}分${Math.floor(res.time % 60)}秒`)}
      </p>
    </Sheet>
  );
}
const ADVICE: Record<string, string> = {
  q1: "扇の中へ入らない。見回りは角で立ち止まる。背中へ回れば、刀は音がしない",
  q2: "灯した管どうしをつなぐように進む。残りの熱が半分を切ったら、次の袋より先に管へ",
  q3: "列の前に敵がいると、みんな止まる。まず前を空けて、次に後ろ",
  f3: "橙の矢印が付いた敵が、列を狙っている。戦車と狙撃から先に",
  m1: "止まって撃ち合わない。撃ちながら横へ動くと、大半は外れる",
  m2: "車列を先に。護衛は後からでも追いつける",
  n1: "一つ読み出したら、敵が集まる前に次へ走る",
  k1: "押し型の下は敵も潰れる。赤い枠が出たら離れて、追ってくる敵を下に置く",
  k2: "縁で戦わない。留め具は片方ずつ、敵を減らしてから外す",
  m3: "橙の矢印が付いた敵は、熱源を狙っている。そこから落とす。砕氷車は横か後ろから斬ると崩れる",
  r1: "炉は脇から撃てる。敵を全部倒す必要はない",
  r2: "帳簿を三冊取ったら、残りの敵は放って帰投地点へ走る",
  n2: "柱の影が落ちたら、立ち止まらず横へ",
  m4: "記録を三つ読んだら、残りの敵は放っておいていい",
  m5: "張りつくと排熱が来る。斬ったら離れ、白い線が満ちた時にまた入る",
  f1: "砲を先に潰す。炉が開いたら、斬るのが一番効く",
  f2: "橙の矢印が付いた敵が、制御核を狙っている。南からの砕氷車は横から崩す",
};
