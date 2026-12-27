// 崩れていく時刻。1 tick は 1/20 秒
import { AREA } from "./color.ts";
import { hasCarpet, hasPowder } from "./cells.ts";
import { neighbor, type Plan } from "./plan.ts";

export const TICKS_PER_SECOND = 20;

/** 支えが無くなってから落ち始めるまで */
const DELAY = 2;

/** 落ち始めてからの時間 → 落ちた距離。ゲームと同じで、毎 tick 0.04 ずつ速くなり、空気の抵抗で 2% 遅くなる */
const DROPS: number[] = [0];
for (let v = 0, d = 0; d < 400;) {
  v += 0.04;
  d += v;
  v *= 0.98;
  DROPS.push(d);
}

/** 落ちた距離。distance まで落ちたら止まる */
export const dropAt = (ticks: number, distance: number): number => {
  if (ticks <= 0) return 0;
  const n = Math.floor(ticks);
  const a = DROPS[Math.min(n, DROPS.length - 1)]!;
  const b = DROPS[Math.min(n + 1, DROPS.length - 1)]!;
  return Math.min(distance, a + (b - a) * (ticks - n));
};

export interface Fall {
  /**
   * 松明が外れる時刻。コンクリートパウダーが無いマスでは、カーペットも一緒に外れる。
   * 空中に何も無いマスは 0
   */
  readonly torch: Uint16Array;
  /** コンクリートパウダーが落ち始める時刻。上のカーペットも一緒に外れる。無いマスは 0 */
  readonly powder: Uint16Array;
  /** 全部が落ち終わる時刻 */
  readonly end: number;
}

/** 0 で、いちばん下のブロックを壊す */
export const fallTimes = (plan: Plan): Fall => {
  const torch = new Uint16Array(AREA);
  const powder = new Uint16Array(AREA);
  let end = 0;
  // 支えのあるマスから先に決まるように、低い順に見る
  const cells = Array.from({ length: AREA }, (_, i) => i).filter((i) => plan.heights[i]! > 0).sort((a, b) => plan.heights[a]! - plan.heights[b]!);
  for (const i of cells) {
    torch[i] = i === plan.start ? 0 : powder[neighbor(i, plan.supports[i]!)]!;
    if (hasPowder(plan.kinds[i]!)) powder[i] = torch[i]! + DELAY;
    const height = plan.heights[i]!;
    const landing = DROPS.findIndex((d) => d >= height + (hasCarpet(plan.kinds[i]!) ? 1 : 0));
    end = Math.max(end, Math.max(torch[i]!, powder[i]!) + landing);
  }
  return { torch, powder, end };
};
