// 追いかけの曲を流す時間。自動カメラの分は scripts/replay/score.ts が、だれか 1 人を見ているときの分は sound.ts が作る
const TPS = 20;

const BAR = (4 * 60) / 152;
/** 追いかけの曲の形。bar は 1 小節の長さ [秒]、starts は曲を始められるところ [小節]。追いかけのたびに違うところから始める */
export const CHASE = { bars: 48, bar: BAR, starts: [0, 16, 32] };

interface Part {
  a: number;
  b: number;
  /** 実際に追いかけていた長さ */
  hot: number;
}
/** 間が短いものをつなげる */
const join = (list: readonly Part[]): Part[] => {
  const out: Part[] = [];
  for (const { a, b, hot } of list) {
    const last = out.at(-1);
    if (last && a - last.b < 9 * TPS) {
      last.hot += Math.max(0, hot - Math.max(0, last.b - a));
      last.b = Math.max(last.b, b);
    } else out.push({ a, b, hot });
  }
  return out;
};

/** 曲が細かく切り替わらないように、近い追いかけはつなげ、短すぎるものは除き、残ったものは 14 秒以上にする */
export const actionOf = (chases: readonly (readonly [from: number, to: number])[]): [number, number][] =>
  join(
    join(chases.toSorted((p, q) => p[0] - q[0]).map(([a, b]) => ({ a, b, hot: b - a })))
      .filter(({ hot }) => hot > 2.5 * TPS)
      .map(({ a, b, hot }) => ({ a, b: Math.max(b + 2 * TPS, a + 14 * TPS), hot })),
  ).map(({ a, b }) => [a, b]);
