// 動画の時刻と、録画の時刻の対応。早送りや、つなぎ合わせで編集した動画では、区間ごとに速さが違う

/** 動画の 1 区間 */
export interface Cue {
  /** 動画の中での始まり [秒] */
  at: number;
  /** 録画の中での始まりと終わり [tick] */
  a: number;
  b: number;
  /** 何倍速か */
  rate: number;
}

const TPS = 20;

export const cueAt = (cues: ReadonlyArray<Cue>, tick: number): Cue | undefined => cues.find((c) => tick >= c.a && tick < c.b);
/** 録画の時刻 → 動画の時刻 [秒]。動画に無ければ undefined */
export const toFilm = (cues: ReadonlyArray<Cue>, tick: number): number | undefined => {
  const c = cueAt(cues, tick);
  return c && c.at + (tick - c.a) / TPS / c.rate;
};
/** 動画の時刻 [秒] → 録画の時刻。どの区間より前なら、はじめの区間の始まり */
export const toTick = (cues: ReadonlyArray<Cue>, seconds: number): number => {
  const c = cues.findLast((e) => seconds >= e.at) ?? cues[0]!;
  return Math.min(c.b - 1e-6, Math.max(c.a, c.a + (seconds - c.at) * TPS * c.rate));
};
