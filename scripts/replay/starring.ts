// 動画のカメラに、だれが写っているかを、位置と向きから求める。長く回しっぱなしのカットで、右下に出す人を決めるのに使う
import { cameraAt, type Lens } from "./camera-path.ts";

const RAD = Math.PI / 180;
/** 調べる間隔 [tick] */
const STEP = 20;
/** 縦の画角 70 度、高さ 360 の画面での、1 ブロック先の 1 ブロックの大きさ */
const SCALE = 180 / Math.tan(35 * RAD);
/** 身長がこの高さ (360 のうち) より小さい人は、だれだか分からない */
const SMALL = 9;
/** 主役を替えるのに要る差。替わりすぎて読めなくならないようにする */
const SWITCH = 3;

/** 主役のほかに出すのは、この人数まで */
const BESIDE = 3;
/** 登っている最中ではない人の、主役になりにくさ */
const RESTING = 0.4;

/** 画面の中での大きさとまんなかへの近さ (0〜1)。写っていなければ 0 */
export const presence = ([cx, cy, cz, yaw, pitch]: Lens, [x, y, z]: [x: number, y: number, z: number]): number => {
  const [dx, dy, dz] = [x - cx, y + 0.9 - cy, z - cz];
  const [sy, cyaw, sp, cp] = [Math.sin(yaw * RAD), Math.cos(yaw * RAD), Math.sin(pitch * RAD), Math.cos(pitch * RAD)];
  const flat = -dx * sy + dz * cyaw;
  const depth = flat * cp - dy * sp;
  if (depth < 0.5) return 0;
  const right = (-dx * cyaw - dz * sy) * (SCALE / depth);
  const up = (flat * sp + dy * cp) * (SCALE / depth);
  const height = (1.8 * SCALE) / depth;
  if (Math.abs(right) > 310 || Math.abs(up) > 170 || height < SMALL) return 0;
  return Math.min(1, height / 30) * (1 - 0.6 * Math.min(1, Math.hypot(right / 320, up / 180)));
};

/** 写るかもしれない人の動き。climb は、登っていた時間 [始まり, 終わり]。登っている最中の人を、主役に選びやすくする */
export interface Climber {
  climb?: readonly [from: number, to: number, ...rest: ReadonlyArray<unknown>];
  x: ArrayLike<number>;
  y: ArrayLike<number>;
  z: ArrayLike<number>;
  f: ArrayLike<number>;
}

/**
 * 時刻 a から b までに写っている人の移り変わり [時刻, 人の番号の並び]。はじめの人が主役
 * @param keys カメラのキーフレーム
 */
export const castsOf = (keys: ReadonlyArray<ReadonlyArray<number>>, people: ReadonlyArray<Climber>, a: number, b: number): ReadonlyArray<[number, ReadonlyArray<number>]> => {
  const times: number[] = [];
  for (let t = a; t < b; t += STEP) times.push(t);
  const seen = times.map((t) => {
    const lens = cameraAt(keys, t);
    return people.map((p) => (p.f[t]! & 1 ? presence(lens, [p.x[t]!, p.y[t]!, p.z[t]!]) : 0));
  });
  // 主役は、よく写っていることと、あまり替わらないことの両方がいちばんよくなる並び。最後の番号は「だれもいない」
  const none = people.length;
  const eager = (i: number, t: number) => (!people[i]!.climb || (t >= people[i]!.climb[0] && t < people[i]!.climb[1]) ? 1 : RESTING);
  let best = Array<number>(none + 1).fill(0);
  const from = seen.map((s, n) => {
    const top = best.indexOf(Math.max(...best));
    const back = best.map((v, i) => (v >= best[top]! - SWITCH ? i : top));
    best = best.map((v, i) => Math.max(v, best[top]! - SWITCH) + (i === none ? 0.1 : s[i]! * eager(i, times[n]!) || -0.3));
    return back;
  });
  const main = Array<number>(times.length);
  let now = best.indexOf(Math.max(...best));
  for (let n = times.length - 1; n >= 0; n--) {
    main[n] = now;
    now = from[n]![now]!;
  }
  /** ほかの人は、前後 5 秒の多くで写っていたら出す */
  const beside = (n: number, i: number) => {
    const near = seen.slice(Math.max(0, n - 5), n + 6);
    return near.filter((s) => s[i]! > 0.15).length > near.length * 0.7;
  };
  const out: [number, ReadonlyArray<number>][] = [];
  times.forEach((t, n) => {
    // 前から出ている人を、先に残す
    const shown = out.at(-1)?.[1] ?? [];
    const others = main[n] === none ? [] : people.map((_, i) => i).filter((i) => i !== main[n] && beside(n, i)).sort((i, j) => Number(shown.includes(j)) - Number(shown.includes(i)) || seen[n]![j]! - seen[n]![i]!).slice(0, BESIDE);
    const cast = main[n] === none ? [] : [main[n]!, ...others];
    // 人が同じなら、並びは替えない
    if (!out.length || shown[0] !== cast[0] || shown.length !== cast.length || cast.some((i) => !shown.includes(i))) out.push([t, cast]);
  });
  return out;
};
