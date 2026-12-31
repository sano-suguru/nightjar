// 実績。id はそのまま Steam 側の登録名に使う
export interface AchCtx {
  done: string[];
  flag: string[];
  rank: Record<string, string>;
  best: Record<string, number>;
  total: number;
  read: number;
  recs: number;
  heard: string[];
  run?: {
    id: string;
    win: boolean;
    dmg: number;
    time: number;
    kits: number;
    press: number;
    easy: boolean;
    clean?: boolean;
  };
}
export const ACH: { id: string; name: string; text: string; ok(c: AchCtx): boolean }[] = [
  {
    id: "NJ_FIRST",
    name: "三年ぶりの音",
    text: "最初の依頼を終える",
    ok: (c) => c.done.includes("m1"),
  },
  {
    id: "NJ_HATSU",
    name: "三つめの椀",
    text: "ハツを連れて帰る",
    ok: (c) => c.done.includes("n1"),
  },
  { id: "NJ_MILL", name: "六十杯", text: "製粉廠の軸を起こす", ok: (c) => c.done.includes("k1") },
  {
    id: "NJ_FURNACE",
    name: "静かな管",
    text: "増熱廠の炉をすべて壊す",
    ok: (c) => c.done.includes("r1"),
  },
  {
    id: "NJ_LEDGER",
    name: "読める字",
    text: "帳簿を三冊とも持ち出す",
    ok: (c) => c.done.includes("r2"),
  },
  { id: "NJ_SHAFT", name: "底はない", text: "大竪坑を渡りきる", ok: (c) => c.done.includes("n2") },
  {
    id: "NJ_HOME",
    name: "ただいま",
    text: "アズマの記録を持ち帰る",
    ok: (c) => c.done.includes("m4"),
  },
  {
    id: "NJ_NAMES",
    name: "十一万行",
    text: "住民の原簿を持ち帰る",
    ok: (c) => c.done.includes("k2"),
  },
  {
    id: "NJ_SPARE",
    name: "夜番は二人",
    text: "ミミズクを見逃す",
    ok: (c) => c.flag.includes("spare"),
  },
  {
    id: "NJ_KILL",
    name: "空いた席",
    text: "ミミズクにとどめを刺す",
    ok: (c) => c.flag.includes("kill"),
  },
  { id: "NJ_SKY", name: "色の名前", text: "天蓋を墜とす", ok: (c) => c.done.includes("f1") },
  { id: "NJ_LIGHT", name: "七つめの灯", text: "天蓋を守る", ok: (c) => c.done.includes("f2") },
  {
    id: "NJ_BOTH",
    name: "選ばなかったほう",
    text: "二つの結末を見る",
    ok: (c) => c.done.includes("f1") && c.done.includes("f2"),
  },
  { id: "NJ_READ", name: "立ち読み歓迎", text: "記録を20件読む", ok: (c) => c.read >= 20 },
  {
    id: "NJ_GHOST",
    name: "生きているほうへ",
    text: "一度も見つからずに、下の階の4人を見つける",
    ok: (c) => c.run?.id === "q1" && !!c.run.win && !!c.run.clean,
  },
  { id: "NJ_SEED", name: "おはよう", text: "種を4袋、持ち帰る", ok: (c) => c.done.includes("q2") },
  {
    id: "NJ_WALK",
    name: "歩く速さで",
    text: "24人を、一人もはぐれさせずに連れていく",
    ok: (c) => c.run?.id === "q3" && !!c.run.win && !!c.run.clean,
  },
  { id: "NJ_CALL", name: "定時連絡", text: "第五塔へ行く", ok: (c) => c.done.includes("s5") },
  {
    id: "NJ_ROOM",
    name: "空いた椀",
    text: "三つめの選び方をする",
    ok: (c) => c.done.includes("f3"),
  },
  {
    id: "NJ_S",
    name: "遅れずに整列",
    text: "どれかの任務で評価Sを取る",
    ok: (c) => Object.values(c.rank).includes("S"),
  },
  {
    id: "NJ_ALLS",
    name: "一番機の成績",
    text: "10の任務で評価Sを取る",
    ok: (c) => Object.values(c.rank).filter((r) => r === "S").length >= 10,
  },
  {
    id: "NJ_CLEAN",
    name: "塗りたて",
    text: "損傷を軽くせず、被弾1,000以下で任務を終える",
    ok: (c) => !!c.run?.win && !c.run.easy && c.run.dmg <= 1000,
  },
  {
    id: "NJ_PRESS",
    name: "挽き方いろいろ",
    text: "一度の出撃で、押し型に敵を3機潰させる",
    ok: (c) => (c.run?.press ?? 0) >= 3,
  },
  {
    id: "NJ_COND",
    name: "冬の上に冬",
    text: "出撃条件を四つとも重ねて勝つ",
    ok: (c) => Object.values(c.best).some((v) => v >= 135),
  },
  { id: "NJ_GOLD", name: "継いだ跡", text: "塗装をすべて手に入れる", ok: (c) => c.total >= 450 },
];

export function earnedAchievements(context: AchCtx, earned: string[]) {
  return ACH.filter((a) => !earned.includes(a.id) && a.ok(context));
}
