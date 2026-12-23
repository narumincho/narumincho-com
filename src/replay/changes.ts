// 鬼の交代。ビューアーの「次の交代」と、自動カメラ (scripts/replay/director.ts) で使う
import type { ReplayData } from "./data.ts";

const TPS = 20;

export interface Change {
  /** 鬼になった (タッチされた) 時刻 */
  at: number;
  /** そのときに鬼をやめた人。分からなければ -1 */
  by: number;
  /** 鬼になった人 */
  to: number;
}

export const changesOf = (data: ReplayData): Change[] => {
  const changes: Change[] = [];
  const touched = data.slot === undefined && data.rows.some((r) => r.spans.some((s) => s[2] === "touch"));
  const spans = data.players.map((p) =>
    (touched
      ? (data.rows.find((r) => r.name === p.name)?.spans ?? []).filter((s) => s[2] === "touch").map(([a, b]): [number, number] => [a, b])
      : p.oni.map(([a, b]): [number, number] => [a, b])
    ).sort((x, y) => x[0] - y[0]),
  );
  spans.forEach((list, to) => {
    let last = Number.NEGATIVE_INFINITY;
    for (const [a, b] of list) {
      // 始めから鬼だった人と、頭の印を付け直しただけのときは数えない
      if (a > TPS && data.games.some((g) => a > g.start + TPS && a < g.end) && a - last > 5 * TPS) {
        let by = -1;
        let at = a;
        let nearest = 20 * TPS;
        spans.forEach((other, j) => {
          if (j === to) return;
          for (const [, end] of other) {
            if (Math.abs(end - a) >= nearest) continue;
            nearest = Math.abs(end - a);
            by = j;
            // 頭の印は、前の鬼が外してから次の人がかぶるまでに間がある。外した時刻のほうが、タッチした瞬間に近い
            at = Math.min(a, end);
          }
        });
        changes.push({ at, by, to });
      }
      last = b;
    }
  });
  return changes.sort((a, b) => a.at - b.at);
};
