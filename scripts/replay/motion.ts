// 録画に残っている、とびとびの位置と向きから、なめらかな動きを作る。
// サーバーがほかの人の位置を送ってくるのは 2 tick に 1 回 (人によっては 6 tick に 1 回) で、通信が遅れると数 tick 止まってからまとめて進む。
// 先の位置も分かっているので、遅らせずに間を埋められる
import { map2 } from "../../src/lib/tuple.ts";
import { COARSE, trace } from "../../src/replay/data.ts";
import type { Lens } from "./camera-path.ts";
import type { Position } from "./flashback.ts";

/** 人が動く速さの上限 [ブロック/tick] */
const LIMIT = 4;
/** 通信の遅れとみなす長さの上限 [tick] */
const LAG = 120;
/** 届く間隔に対する、ならす幅。録画した本人の動き (毎 tick 正確に残っている) を間引いて復元し、本物と比べて決めた */
const SOFT = 0.7;

/** [tick, x, y, z, yaw, pitch] の中の番号 */
const PLACE: ReadonlyArray<number> = [1, 2, 3];
const FLAT: ReadonlyArray<number> = [1, 3];
const LOOK: ReadonlyArray<number> = [4, 5];

/** [tick, ...値] */
type Point = ReadonlyArray<number>;

/** 値の変わったところだけを残す */
const changes = (list: ReadonlyArray<Point>, axes: ReadonlyArray<number>) => list.filter((e, i) => i === 0 || axes.some((k) => e[k] !== list[i - 1]![k]));

const distance = (a: Point, b: Point, axes: ReadonlyArray<number>) => Math.hypot(...axes.map((k) => a[k]! - b[k]!));

/** i から dir の向きに 4 tick 以上たどったときの速さ */
const speed = (list: ReadonlyArray<Point>, i: number, dir: number, axes: ReadonlyArray<number>, limit = LIMIT): number => {
  let path = 0;
  let time = 0;
  for (let k = i; time < 4 && list[k + dir]; k += dir) {
    const gap = Math.abs(list[k + dir]![0]! - list[k]![0]!);
    const d = distance(list[k]!, list[k + dir]!, axes);
    if (d / gap > limit) break;
    path += d;
    time += gap;
  }
  return time ? path / Math.max(4, time) : 0;
};

/**
 * 瞬間移動か。通信が遅れただけのときは、間を埋める
 * @param time 動きにかかったとみられる時間
 * @param near 前後の速さ
 */
const warped = (list: ReadonlyArray<Point>, i: number, time: number, near: number): boolean => {
  const [a, b] = [list[i - 1]!, list[i]!];
  const gap = b[0]! - a[0]!;
  const [d, flat, rise] = [distance(a, b, PLACE), distance(a, b, FLAT), b[2]! - a[2]!];
  if (d / time > LIMIT) return true;
  // 止まっていたのに、急に離れたところにいる
  if (d > 1.5 && (near < 0.05 || gap > LAG)) return true;
  if (flat > 1.5 && Math.max(speed(list, i - 1, -1, FLAT), speed(list, i, 1, FLAT)) < 0.05) return true;
  // 走って行ける距離ではない
  if (d > 8 && d / time > Math.max(1.2, near * 4)) return true;
  // 上るには、横へも動く
  return gap > 20 && rise > 1.5 + flat;
};

/** 1 回の動きにかける時間の範囲、前後が止まっているときの速さ、いつもならす間隔、瞬間移動があるか */
interface Rule {
  least: number;
  most: number;
  slow: number;
  base: number;
  warps?: boolean;
}

/** 折れ線の角と、角と角の間 [始まり, 終わり, 動くのにかけた時間 (止まっていたら 0)] */
interface Piece {
  from: number;
  to: number;
  points: ReadonlyArray<Point>;
  steps: [from: number, to: number, time: number][];
}

/** 値の番号 → 1 tick ごとの値 */
type Lines = Record<number, Float64Array>;

/**
 * とびとびの値を 1 tick ごとにする。結果は、瞬間移動で区切った区間ごとの {from, to, 値の番号: 値の並び}
 * @param list 値の変わったところだけ
 * @param axes 一緒に動く値の番号
 */
function fill(list: ReadonlyArray<Point>, axes: ReadonlyArray<number>, end: number, { least, most, slow, base, warps }: Rule): ReadonlyArray<{ from: number; to: number } & Lines> {
  const pieces: Piece[] = [];
  let points = [list[0]!];
  let steps: Piece["steps"] = [];
  const cut = (at: number) => {
    pieces.push({ from: points[0]![0]!, to: at, points, steps });
    steps = [];
  };
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1]!, list[i]!];
    const gap = b[0]! - a[0]!;
    const d = distance(a, b, axes);
    const [before, after] = map2([-1, 1], (dir) => speed(list, dir < 0 ? i - 1 : i, dir, axes, warps ? LIMIT : Infinity));
    const near = Math.max(before, after);
    // 止まっていたのか、動いている途中で届かなかっただけなのかは、前後の速さで動いたときにかかる時間で決める
    // 動いている途中の 1 tick だけの止まりは、届くのが遅れただけ
    const time = gap === 2 && Math.min(before, after) > slow / 2 ? 2 : Math.min(gap, most, Math.max(least, Math.round(d / Math.max(slow, near))));
    if (warps && warped(list, i, time, near)) {
      cut(b[0]!);
      points = [b];
      continue;
    }
    if (time < gap) {
      points.push([b[0]! - time, ...a.slice(1)]);
      steps.push([a[0]!, b[0]! - time, 0]);
    }
    points.push(b);
    steps.push([b[0]! - time, b[0]!, time]);
  }
  cut(end);
  return pieces.map((p) => ({ from: p.from, to: p.to, ...smooth(p, axes, base) }));
}

/** 角を通る、行き過ぎのない曲線 (PCHIP) にして、届いた時刻の乱れをならす */
function smooth({ from, to, points, steps }: Piece, axes: ReadonlyArray<number>, base: number): Lines {
  const n = Math.max(1, to - from);
  const wide = new Float64Array(n);
  for (const [a, b, time] of steps) if (time) for (let t = a; t <= b; t++) if (t - from < n) wide[t - from] = Math.max(wide[t - from]!, base, time > 1 ? Math.min(4, time) : 0);
  // ならす幅は、間が空いていたところほど広く
  const width = Float64Array.from(wide, (_, i) => {
    let [sum, w] = [0, 0];
    for (let k = -4; k <= 4; k++) {
      sum += (wide[i + k] ?? 0) * (5 - Math.abs(k));
      w += 5 - Math.abs(k);
    }
    return (sum / w) * SOFT;
  });
  const out: Lines = {};
  for (const k of axes) {
    const slopes = points.map((p, i) => {
      const [a, b] = [points[i - 1], points[i + 1]];
      if (!a || !b) return 0;
      const [h0, h1] = [p[0]! - a[0]!, b[0]! - p[0]!];
      const [d0, d1] = [(p[k]! - a[k]!) / h0, (b[k]! - p[k]!) / h1];
      if (d0 * d1 <= 0) return 0;
      const [w0, w1] = [2 * h1 + h0, h1 + 2 * h0];
      return (w0 + w1) / (w0 / d0 + w1 / d1);
    });
    const line = new Float64Array(n);
    let i = 0;
    for (let t = 0; t < n; t++) {
      while (i + 1 < points.length && points[i + 1]![0]! <= t + from) i++;
      const [a, b] = [points[i]!, points[i + 1]];
      if (!b) {
        line[t] = a[k]!;
        continue;
      }
      const h = b[0]! - a[0]!;
      const f = (t + from - a[0]!) / h;
      line[t] = a[k]! * (1 + 2 * f) * (1 - f) ** 2 + slopes[i]! * h * f * (1 - f) ** 2 + b[k]! * f * f * (3 - 2 * f) + slopes[i + 1]! * h * f * f * (f - 1);
    }
    // 端では、点対称に折り返して、端の値が動かないようにする
    const at = (t: number) => (t < 0 ? 2 * line[0]! - line[Math.min(n - 1, -t)]! : t >= n ? 2 * line[n - 1]! - line[Math.max(0, 2 * n - 2 - t)]! : line[t]!);
    out[k] = line.map((v, t) => {
      const s = width[t]!;
      if (s < 0.3) return v;
      let [sum, w] = [0, 0];
      for (let j = -Math.ceil(s * 3); j <= Math.ceil(s * 3); j++) {
        const g = Math.exp((-j * j) / (2 * s * s));
        sum += at(t + j) * g;
        w += g;
      }
      return sum / w;
    });
  }
  return out;
}
/**
 * 1 人の、続けて見えていた間の動き
 * @param pos [tick, x, y, z, yaw, pitch] の並び
 * @param end 見えなくなった tick
 * @param own 録画した本人か。毎 tick 正確に残っているので、欠けたところだけを直す
 * @returns [x, y, z, yaw, pitch]
 */
export function motionOf(pos: ReadonlyArray<Position>, end: number, own: boolean): (t: number) => Lens {
  // 角度は 360 度をまたいでも続くようにする
  let turned = 0;
  const list = pos.map((e, i) => {
    if (i) turned -= Math.round((e[4] - pos[i - 1]![4]) / 360) * 360;
    return [e[0], e[1], e[2], e[3], e[4] + turned, e[5]];
  });
  const places = changes(list, PLACE);
  const gaps = places.slice(1).map((e, i) => e[0]! - places[i]![0]!).sort((a, b) => a - b);
  /** ふだん届く間隔 */
  const usual = Math.min(6, gaps[gaps.length >> 1] ?? 1);
  const least = Math.min(2, usual);
  const base = own ? 0 : 2;
  const place = fill(places, PLACE, end, { least, most: Infinity, slow: 0.12, base, warps: true });
  // 向きは急に変わるものなので、止まっていた分までは埋めない
  const look = fill(changes(list, LOOK), LOOK, end, { least, most: Math.ceil(usual * 1.5), slow: 4, base });
  return (t) => {
    const p = place.findLast((e) => e.from <= t) ?? place[0]!;
    const q = look[0]!;
    const [i, j] = [Math.max(0, Math.min(p[1]!.length - 1, t - p.from)), Math.max(0, Math.min(q[4]!.length - 1, t - q.from))];
    return [p[1]![i]!, p[2]![i]!, p[3]![i]!, q[4]![j]!, q[5]![j]!];
  };
}

/**
 * 位置や向きの 1 列を、tracks.bin に書く形にする。読むのは src/replay/data.ts。
 * なめらかな動きは、まばらな点からの補完でほとんど戻せるので、error より大きくずれるところだけ直す。誰にも見えていない (flags の 1 が立っていない) あいだは書かない
 */
export const pack = (values: Float64Array, flags: Uint8Array, scale: number, error: number): Buffer => {
  const n = values.length;
  // 見えている tick の補完に使う点は、見えていなくても要る
  const needed = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (flags[i]! & 1) needed.fill(1, Math.max(0, i - COARSE * 2), i + COARSE * 2 + 1);
  const out = Buffer.alloc(n * 3);
  let k = 0;
  trace(n, scale, (i, guess) => {
    const miss = values[i]! - guess;
    const write = needed[i] && (i % COARSE === 0 || Math.abs(miss) >= error);
    const v = write ? Math.round(miss * scale) : 0;
    const bits = (v << 1) ^ (v >> 31);
    for (let part = 0; part < 3; part++) out[n * part + k] = bits >> (part * 8);
    k++;
    return v;
  });
  return out;
};
