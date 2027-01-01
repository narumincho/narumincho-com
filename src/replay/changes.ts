// 鬼の交代。ビューアーの「次の交代」、自動カメラ (scripts/replay/director.ts)、うまさランキングの元のデータ (scripts/kakure-oni-games.ts) で使う
import type { ReplayData, Track } from "./data.ts";

const TPS = 20;

export interface Change {
  /** 鬼になった (タッチされた) 時刻 */
  at: number;
  /** そのときに鬼をやめた人。分からなければ -1 */
  by: number;
  /** 鬼になった人 */
  to: number;
}

/** 鬼になった、または鬼をやめた、人と時刻 */
export interface Turn {
  who: number;
  at: number;
}

/** 組にしないで残すときの、ありえなさ */
const ALONE = 4;

/** 表の行ごとに、別々の列を 1 つずつ選んで、合計をいちばん小さくする (ハンガリー法)。列は行より多いこと */
const assign = (cost: ReadonlyArray<ReadonlyArray<number>>): ReadonlyArray<number> => {
  const [n, m] = [cost.length, cost[0]?.length ?? 0];
  const [u, v] = [new Array<number>(n + 1).fill(0), new Array<number>(m + 1).fill(0)];
  /** 列を選んでいる行。0 は、まだだれも選んでいない */
  const row = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    const least = new Array<number>(m + 1).fill(Number.POSITIVE_INFINITY);
    const from = new Array<number>(m + 1).fill(0);
    const used = new Array<boolean>(m + 1).fill(false);
    row[0] = i;
    let j = 0;
    do {
      used[j] = true;
      let [step, next] = [Number.POSITIVE_INFINITY, 0];
      for (let k = 1; k <= m; k++) {
        if (used[k]) continue;
        const c = cost[row[j]! - 1]![k - 1]! - u[row[j]!]! - v[k]!;
        if (c < least[k]!) [least[k], from[k]] = [c, j];
        if (least[k]! < step) [step, next] = [least[k]!, k];
      }
      for (let k = 0; k <= m; k++) {
        if (used[k]) {
          u[row[k]!]! += step;
          v[k]! -= step;
        } else least[k]! -= step;
      }
      j = next;
    } while (row[j] !== 0);
    for (; j !== 0; j = from[j]!) row[j] = row[from[j]!]!;
  }
  const out = new Array<number>(n).fill(-1);
  row.forEach((i, j) => {
    if (j > 0 && i > 0) out[i - 1] = j - 1;
  });
  return out;
};

/**
 * 鬼になった人ごとに、だれから鬼を渡されたか (ends の番号)。分からなければ -1。
 * 同じころに何人も入れ替わるので、時刻の近さだけで決めると取り違える。タッチしたのなら、そのころに 2 人はすぐ近くにいたはず。
 * exact は、頭の印ではなく、記録の表に書かれたタッチの時刻で比べるとき
 */
export const handovers = (starts: ReadonlyArray<Turn>, ends: ReadonlyArray<Turn>, tracks: ReadonlyArray<Pick<Track, "x" | "y" | "z" | "flags">>, exact: boolean): ReadonlyArray<number> => {
  /** タッチしたころに、いちばん近づいた距離 [ブロック]。どちらかが映っていなければ undefined */
  const nearest = (p: number, q: number, at: number) => {
    const [a, b] = [tracks[p]!, tracks[q]!];
    let least: number | undefined;
    for (let t = Math.max(0, at - 5 * TPS); t <= Math.min(a.x.length - 1, at + TPS); t += 2) {
      if (!(a.flags[t]! & 1) || !(b.flags[t]! & 1)) continue;
      const d = Math.hypot(a.x[t]! - b.x[t]!, a.y[t]! - b.y[t]!, a.z[t]! - b.z[t]!);
      if (least === undefined || d < least) least = d;
    }
    return least;
  };
  const cost = (start: Turn, end: Turn): number => {
    const passed = (start.at - end.at) / TPS;
    if (start.who === end.who || passed < -20 || passed > 60) return 1e6;
    // 印は、前の鬼が外してから 4 秒ほどで次の人がかぶる。かぶってから外すことは、あまりない
    const late = exact ? Math.abs(passed) / 4 : passed < 0 ? 0.5 - passed / 3 : Math.abs(passed - 4) / 8;
    const d = nearest(start.who, end.who, Math.min(start.at, end.at));
    return late + (d === undefined ? 2.5 : Math.min(exact ? 2.5 : 5, Math.max(0, d - 2) / 2));
  };
  const table = starts.map((s) => [...ends.map((e) => cost(s, e)), ...starts.map(() => ALONE)]);
  return assign(table).map((j) => (j < ends.length ? j : -1));
};

export const changesOf = (data: ReplayData, tracks: ReadonlyArray<Track>): ReadonlyArray<Change> => {
  const touched = data.slot === undefined && data.rows.some((r) => r.spans.some((s) => s[2] === "touch"));
  const spans = data.players.map((p) =>
    (touched
      ? (data.rows.find((r) => r.name === p.name)?.spans ?? []).filter((s) => s[2] === "touch").map(([a, b]): [number, number] => [a, b])
      : p.oni.map(([a, b]): [number, number] => [a, b])
    ).sort((x, y) => x[0] - y[0]),
  );
  const starts = spans.flatMap((list, who) => {
    let last = Number.NEGATIVE_INFINITY;
    return list.flatMap(([a, b]): ReadonlyArray<Turn> => {
      // 始めから鬼だった人と、頭の印を付け直しただけのときは数えない
      const fresh = a > TPS && data.games.some((g) => a > g.start + TPS && a < g.end) && a - last > 5 * TPS;
      last = b;
      return fresh ? [{ who, at: a }] : [];
    });
  });
  const ends = spans.flatMap((list, who) => list.map(([, at]): Turn => ({ who, at })));
  return handovers(starts, ends, tracks, touched)
    .map((j, i): Change => {
      const [start, end] = [starts[i]!, ends[j]];
      // 頭の印は、前の鬼が外してから次の人がかぶるまでに間がある。外した時刻のほうが、タッチした瞬間に近い
      return { at: Math.min(start.at, end?.at ?? start.at), by: end?.who ?? -1, to: start.who };
    })
    .sort((a, b) => a.at - b.at);
};
