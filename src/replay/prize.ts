// 各プレイヤーの、その時点の賞金。賞金がない回は、鬼にならずに逃げていた秒数
import type { ReplayData, Track } from "./data.ts";

const TPS = 20;
/** 始まりと終わりから、この時間だけ映っていなくても、いたとみなす (scripts/kakure-oni-games.ts と同じ) */
const EDGE = 60 * TPS;

interface Rule {
  /** 数えるのは、始まりからこの秒数まで */
  seconds?: number;
  /** 1 秒逃げるごとの額 */
  rate?: number;
  /** 鬼のあいだに、1 秒ごとに入る額 */
  oni?: number;
  /** 見つけたイースターエッグ 1 つごとの、割り増し */
  egg?: number;
}
/** 1 秒逃げるごとに 1 増える、という決まりと違う回 */
const RULES: Readonly<Record<number, Rule>> = {
  // 20 秒の枠が 30 個。ゲームはそれより少しだけ長い
  1: { seconds: 600 },
  // 30 秒の枠ごとに 30。鬼だった枠は 0 のはずが、計算ミスで 20 しか引かれていない (記事に「多めになっちゃった」とある)
  2: { oni: 1 / 3 },
  16: { egg: 0.1 },
  17: { rate: 2 },
};

type Span = readonly [number, number];
/** 重なりをまとめる。鬼の印とタッチの時間、参加していない時間は、重なっていることがある */
const union = (spans: ReadonlyArray<Span>): ReadonlyArray<Span> => {
  const out: [number, number][] = [];
  for (const [a, b] of spans.toSorted((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
};
/** 時刻 a から b までのうち、spans に入っている長さ */
const inside = (spans: ReadonlyArray<Span>, a: number, b: number) => spans.reduce((n, [x, y]) => n + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0);

/** いつ呼んでも、その時刻の額が返る */
export type Amount = (t: number) => number;
export interface Purse {
  /** 賞金か、逃げていた秒数か */
  unit: "prize" | "seconds";
  /** players と同じ並び。数えられない人は undefined */
  amounts: ReadonlyArray<Amount | undefined>;
  /** 賞金がない回の、ゲームごとの逃げていた秒数。players と同じ並び。いなかったゲームは undefined */
  ran?: ReadonlyArray<ReadonlyArray<number | undefined>>;
}

/** 参加していた時間 (映り始めてから、映らなくなるまで) */
const present = (track: Pick<Track, "flags"> | undefined, start: number, end: number): Span | undefined => {
  if (!track) return undefined;
  let from = -1;
  let to = -1;
  for (let t = Math.max(0, start); t <= end; t++) {
    if (!(track.flags[t]! & 1)) continue;
    if (from < 0) from = t;
    to = t;
  }
  if (from < 0) return undefined;
  return [from - start < EDGE ? start : from, end - to < EDGE ? end : to];
};

/** 記録の賞金に合わせる前の、決まりどおりに数えた額 */
export const counted = (data: ReplayData, row: ReplayData["rows"][number]): Amount => {
  const game = data.games[0]!;
  const { seconds = Number.POSITIVE_INFINITY, rate = 1, oni = 0, egg = 0 } = RULES[Number(data.no)] ?? {};
  const end = Math.min(game.end, game.start + seconds * TPS);
  // タッチされた時刻が分かる回では、鬼の印ではなくタッチから数える
  const touched = data.rows.some((r) => r.spans.some((s) => s[2] === "touch"));
  const of = (...kinds: ReadonlyArray<string>) => union(row.spans.filter((s) => kinds.includes(s[2])).map(([a, b]): Span => [a, b]));
  const lost = of(touched ? "touch" : "oni", "exit");
  return (t) => {
    const now = Math.min(t, end);
    if (now <= game.start) return 0;
    const caught = inside(lost, game.start, now);
    const eggs = egg && (row.marks ?? []).filter(([at]) => at <= now).length;
    return (((now - game.start - caught + caught * oni) * rate) / TPS) * (1 + eggs * egg);
  };
};

export const purseOf = (data: ReplayData, tracks: ReadonlyArray<Pick<Track, "flags">>): Purse | undefined => {
  // 着いた順の賞金なので、途中の額はない
  if (data.arrivals) return undefined;
  const rowOf = (name: string) => data.rows.find((r) => r.name === name);
  if (data.rows.some((r) => r.prize !== undefined)) {
    return {
      unit: "prize",
      amounts: data.players.map(({ name }) => {
        const row = rowOf(name);
        const prize = row?.prize;
        if (!row || prize === undefined) return undefined;
        const game = data.games[0];
        // ゲームのあとの録画だけが残っている回
        if (!game) return () => prize;
        const count = counted(data, row);
        const total = count(game.end);
        // 記録の額が決まりと合わない人は、最後に記録の額になるように割合を変える。賞金の対象でなかった人は、ずっと 0 になる
        const scale = Math.abs(total - prize) < 1 || total === 0 ? 1 : prize / total;
        return (t) => (t >= game.end ? prize : Math.min(prize, Math.floor(count(t) * scale + 1e-6)));
      }),
    };
  }
  // 鬼のいない回 (闘技場での試合)
  if (!data.players.some((p) => p.oni.length > 0)) return undefined;
  /** 参加者ごと、ゲームごとの数え方 */
  const counts = data.players.map(({ name }, i) => {
    const row = rowOf(name);
    const lost = union((row?.spans ?? []).map(([a, b]): Span => [a, b]));
    return data.games.map((g): Amount | undefined => {
      const stay = row && present(tracks[i], g.start, Math.min(g.end, data.ticks));
      if (!stay) return undefined;
      return (t) => {
        if (t <= stay[0]) return 0;
        const now = Math.min(t, stay[1]);
        return Math.floor((now - stay[0] - inside(lost, stay[0], now)) / TPS);
      };
    });
  });
  return {
    unit: "seconds",
    // 2 ゲームある回は、ゲームごとに数え直す
    amounts: counts.map((list) => (list.some(Boolean) ? (t) => list[data.games.findLastIndex((g) => t >= g.start)]?.(t) ?? 0 : undefined)),
    ran: counts.map((list) => list.map((count) => count?.(data.ticks))),
  };
};
