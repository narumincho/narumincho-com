// 第38回 (ルミエール闘技場) の試合。3 人ずつ 2 チームに分かれ、相手の陣地のまんなかの穴に飛び込むと、自分のチームのライトが 1 つ点く。
// 先に 5 つ点けたチームの勝ち。チームは、革の上着の色で分かれている
import { map2 } from "../../src/lib/tuple.ts";
import type { Match, Team } from "../../src/replay/data.ts";
import type { Log, Recording } from "./flashback.ts";
import type { State } from "./minecraft.ts";

const TPS = 20;
/** 勝ちになる得点 */
const GOAL = 5;
const BOTH = [0, 1] as const satisfies ReadonlyArray<Team>;

/** 会場の、試合をするところ [x, z の範囲] */
const ARENA = [[-1336, -1256], [-2479, -2389]] as const;
/** 柵が開いたときに点くライト。試合の始まりになる */
const GATE: ReadonlyArray<number> = [-1280, 82, -2433];
/** 0: 赤チーム, 1: 青チーム。lamps は得点のライトが並ぶ z、hole は飛び込む穴 (相手の陣地) の z */
const TEAMS = [
  { dye: 0xb02e26, lamps: -2457, hole: -2409.5 },
  { dye: 0x3c44aa, lamps: -2411, hole: -2457.5 },
] as const satisfies Readonly<Record<Team, unknown>>;
const LAMP_Y = 81;
/** 得点のライトの並びの、まんなかの x */
const LAMP_X = -1295.5;
const HOLE_X = -1295.5;
/** 穴の中心から、縁までの広さ */
const EDGE = 3.2;
/** これより下に落ちたら、穴に飛び込んだことにする */
const RIM = 67.5;
/** 飛び込んでからライトが点くまでの、長くてもこれだけ [tick] */
const DELAY = 2 * TPS;

/** 会場のライトから読んだ試合 */
export interface Round {
  start: number;
  end: number;
  winner: Team;
  goals: ReadonlyArray<{ at: number; team: Team }>;
  /** 得点のライトが消えた時刻 */
  reset: number | undefined;
}

/** 条件に合うチーム */
const teamWhere = (test: (team: (typeof TEAMS)[Team]) => boolean): Team | undefined => BOTH.find((team) => test(TEAMS[team]));

/** ライトの記録から、試合の時間と得点の時刻を読む */
export function readMatches(rec: Pick<Recording, "blocks">, states: ReadonlyArray<State>): ReadonlyArray<Round> {
  /** 点いたか (消えたか) の記録 */
  const lamps = rec.blocks.filter(([, , , , v]) => states[v]!.name === "redstone_lamp").map(([t, x, y, z, v]) => ({ t, x, y, z, lit: states[v]!.props.lit === "true" }));
  const gates = lamps.filter((e) => e.lit && e.x === GATE[0] && e.y === GATE[1] && e.z === GATE[2]).map((e) => e.t);
  const matches: Round[] = [];
  const scores = lamps.flatMap((e) => {
    const team = e.y === LAMP_Y ? teamWhere((k) => k.lamps === e.z) : undefined;
    return team === undefined ? [] : [{ ...e, team }];
  });
  gates.forEach((start, i) => {
    const until = gates[i + 1] ?? Number.POSITIVE_INFINITY;
    const goals = scores.filter((e) => e.lit && e.t > start && e.t < until).map(({ t, team }) => ({ at: t, team }));
    const last = map2(BOTH, (team) => goals.filter((g) => g.team === team)[GOAL - 1]?.at ?? Number.POSITIVE_INFINITY);
    const end = Math.min(...last);
    // 柵の仕組みを試しただけのとき
    if (end === Number.POSITIVE_INFINITY) return;
    matches.push({ start, end, winner: last[0] === end ? 0 : 1, goals, reset: scores.find((e) => !e.lit && e.t > end)?.t });
  });
  return matches;
}

/** 上着の色から分かる、チームに入っていた時間 [始まり, 終わり, チーム] */
export const uniformOf = (log: Log<string>, ticks: number): ReadonlyArray<[from: number, to: number, team: Team]> => {
  const spans: [number, number, Team][] = [];
  log.forEach(([t, v], i) => {
    const to = Math.min(ticks, log[i + 1]?.[0] ?? ticks);
    const { id, dye } = v ? JSON.parse(v) : {};
    const team = id === "leather_chestplate" ? teamWhere((k) => k.dye === dye) : undefined;
    if (team !== undefined && to > t) spans.push([t, to, team]);
  });
  return spans;
};

/** 試合の会場にいたか */
export const inArena = (x: number, z: number): boolean => x >= ARENA[0][0] && x <= ARENA[0][1] && z >= ARENA[1][0] && z <= ARENA[1][1];

/** 会場にいた人。a は動き、team は uniformOf の結果 */
export interface Fighter {
  a: { x: ArrayLike<number>; y: ArrayLike<number>; z: ArrayLike<number>; f: ArrayLike<number> };
  team?: ReturnType<typeof uniformOf>;
}

/**
 * 試合ごとの、チームの人と、得点した人。people の番号で返す。origin は残す範囲の角。
 * だれが得点したかは録画に残っていないので、ライトが点く直前に穴へ落ちた人とする
 */
export function matchTeams({ start, end, winner, goals, reset }: Round, people: ReadonlyArray<Fighter>, origin: [x: number, y: number, z: number]): Match {
  const teamAt = (p: Fighter, t: number) => p.team!.find(([a, b]) => t >= a && t < b)?.[2];
  const members = map2(BOTH, (team) => people.flatMap((p, i) => (teamAt(p, start + 5 * TPS) === team ? [i] : [])));
  return {
    start,
    end,
    winner,
    ...(reset === undefined ? {} : { reset }),
    members,
    lamps: map2(BOTH, (team) => [LAMP_X - origin[0], LAMP_Y + 0.5 - origin[1], TEAMS[team].lamps + 0.5 - origin[2]]),
    goals: goals.map(({ at, team }) => {
      const jumps = members[team].flatMap((i) => {
        const { x, y, z, f } = people[i]!.a;
        for (let t = at; t > at - DELAY; t--) {
          const near = Math.abs(x[t]! - HOLE_X) < EDGE && Math.abs(z[t]! - TEAMS[team].hole) < EDGE;
          if (f[t]! & 1 && near && y[t]! < RIM && y[t - 1]! >= RIM) return [[t, i] as const];
        }
        return [];
      }).sort((a, b) => a[0] - b[0]);
      return { at, team, by: jumps.map(([, i]) => i), jump: jumps[0]?.[0] ?? at };
    }),
  };
}
