// リプレイのデータから、参加者ごとの順位を求める。賞金のある回は賞金の順、ない回は鬼にならずに逃げていた秒数の順
import fs from "node:fs";
import zlib from "node:zlib";
import type { ReplayData } from "../replay/data.ts";
import { makeLink } from "../replay/link.ts";
import { purseOf } from "../replay/prize.ts";
import { ONI_GAMES } from "./oni-ranking.ts";

const TPS = 20;

export interface Placing {
  /** 1 つの回に 2 ゲームあるときの名前 */
  label?: string;
  rank: number;
  /** 何人中か */
  of: number;
  unit: "prize" | "seconds";
  amount: number;
}
export interface Entry {
  /** 録画の中の名前 */
  name: string;
  /** アカウントの UUID */
  uuid?: string;
  /** 順位を決められないとき (賞金の対象外、チーム戦など) は空 */
  placings: ReadonlyArray<Placing>;
  /** その人の視点で、始まりから見るリンクの ? から後ろ */
  query: string;
}
export interface Results {
  /** 録画の始まりの日本時間 */
  startedAt?: string;
  entries: ReadonlyArray<Entry>;
}

/** 多い順に順位を付ける。同じ数なら同じ順位 */
export const rank = (list: ReadonlyArray<{ name: string; amount: number }>): ReadonlyMap<string, { rank: number; of: number }> =>
  new Map(list.map(({ name, amount }) => [name, { rank: 1 + list.filter((e) => e.amount > amount).length, of: list.length }]));

/** 賞金の対象か。逃げていた時間があるのに 0 の人は、主催者などで対象外。ずっと鬼だった人の 0 は、そのままの結果 */
export const eligible = (data: Pick<ReplayData, "games" | "slot" | "slots">, row: ReplayData["rows"][number]): boolean => {
  if (row.prize === undefined) return false;
  if (row.prize > 0) return true;
  const [start, end] = data.slot === undefined ? [data.games[0]!.start, data.games[0]!.end] : [0, data.slot * data.slots!];
  let free = start;
  for (const [a, b] of row.spans.toSorted((x, y) => x[0] - y[0])) if (a <= free) free = Math.max(free, b);
  return free >= end;
};

const read = (no: number | string): Results => {
  const unzip = (name: string) => zlib.gunzipSync(fs.readFileSync(`public/replay/${no}/${name}`));
  const data: ReplayData = JSON.parse(unzip("data.bin").toString());
  const placings = new Map<string, ReadonlyArray<Placing>>();
  const add = (unit: Placing["unit"], list: ReadonlyArray<{ name: string; amount: number }>, label?: string) => {
    const ranks = rank(list);
    for (const { name, amount } of list) placings.set(name, [...(placings.get(name) ?? []), { ...(label ? { label } : {}), ...ranks.get(name)!, unit, amount }]);
  };
  if (data.rows.some((r) => r.prize !== undefined)) {
    add("prize", data.rows.filter((r) => eligible(data, r)).map((r) => ({ name: r.name, amount: r.prize! })));
  } else {
    // 参加者は、うまさランキングと同じ (少しだけ映った人は入れない)。秒数は、リプレイの表と同じ
    const games = ONI_GAMES.filter((g) => g.no === no);
    if (games.length) {
      const bytes = unzip("tracks.bin");
      const n = data.ticks + 1;
      // 1 人分は、位置と向きの 5 つの列 (3 バイトずつ) と、映っていたかの列。ここでは最後の列だけを使う
      const tracks = data.players.map((_, i) => ({ flags: bytes.subarray((i * 16 + 15) * n, (i + 1) * 16 * n) }));
      const ran = purseOf(data, tracks)?.ran;
      for (const game of games) {
        const index = Math.max(0, data.games.findIndex((g) => g.label === game.label));
        add("seconds", game.players.flatMap(({ name }) => {
          const amount = ran?.[data.players.findIndex((p) => p.name === name)]?.[index];
          return amount === undefined ? [] : [{ name, amount }];
        }), game.label);
      }
    }
  }
  const uuids: ReadonlyMap<string, string> = new Map([...data.rows, ...data.players].flatMap(({ name, uuid }) => (uuid ? [[name, uuid] as const] : [])));
  return {
    startedAt: data.startedAt,
    entries: [...new Set([...data.rows, ...data.players].map((p) => p.name))].map((name) => {
      const climb = data.rows.find((r) => r.name === name)?.spans.find((s) => s[2] === "climb");
      const seconds = Math.max(0, (climb?.[0] ?? data.games[0]?.start ?? 0) / TPS);
      // 録画に映っていない人は、その人の視点では見られない
      const seen = data.players.some((p) => p.name === name);
      return {
        name,
        uuid: uuids.get(name),
        placings: placings.get(name) ?? [],
        query: seen ? makeLink("", { seconds, look: { kind: "player", name, mode: "tp" }, glow: true }) : "",
      };
    }),
  };
};

const cache = new Map<number | string, Results>();
/** その回の結果。同じ回は 1 度だけ読む */
export const resultsOf = (no: number | string): Results => {
  const known = cache.get(no);
  if (known) return known;
  const results = read(no);
  cache.set(no, results);
  return results;
};

/** ids (いまと前のアカウントの UUID) の人の結果 */
export const entryOf = (no: number | string, ids: ReadonlyArray<string>): Entry | undefined => {
  const mine = resultsOf(no).entries.filter((e) => e.uuid && ids.includes(e.uuid));
  return mine.find((e) => e.placings.length) ?? mine[0];
};
