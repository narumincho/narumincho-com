// Flashback の編集画面で置いたカメラのキーフレームを、書き出した動画と同じようにつなぐ。
// 式は Flashback (2025 年 1 月) の CatmullRom.java と KeyframeTrack.java の「SMOOTH」と同じ
/** キーフレームの位置は足元なので、目の高さを足す */
export const EYE = 1.62;

const wrap = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;
/** 0 で割るときは、まんなかにする */
const ratio = (t: number, a: number, b: number): number => (a === b ? 0.5 : (t - a) / (b - a));
const lerp = (a: number, b: number, f: number): number => a + (b - a) * f;

/**
 * 4 つの値を通る曲線の、2 つ目と 3 つ目のあいだの amount (0〜1) のところ。
 * gaps は値どうしの離れぐあい (距離の平方根)、times はキーフレームの間隔。速さが急に変わらないように、離れぐあいを間隔に近づけてから使う
 */
const spline = (p: ReadonlyArray<ReadonlyArray<number>>, gaps: ReadonlyArray<number>, times: ReadonlyArray<number>, amount: number): ReadonlyArray<number> => {
  const total = gaps.reduce((a, b) => a + b, 0);
  if (total === 0) return p[1]!;
  const relation = times.reduce((a, b) => a + b, 0) / total;
  const d = gaps.map((g, i) => (times[i]! > 0 ? (g * relation) / Math.max(0.4, Math.min(2.5, (g * relation) / times[i]!)) : 0));
  const [t0, t1, t2, t3] = [0, d[0]!, d[0]! + d[1]!, d[0]! + d[1]! + d[2]!] as const;
  const t = t1 + (t2 - t1) * amount;
  return p[0]!.map((_, k) => {
    const a1 = lerp(p[0]![k]!, p[1]![k]!, ratio(t, t0, t1));
    const a2 = lerp(p[1]![k]!, p[2]![k]!, ratio(t, t1, t2));
    const a3 = lerp(p[2]![k]!, p[3]![k]!, ratio(t, t2, t3));
    return lerp(lerp(a1, a2, ratio(t, t0, t2)), lerp(a2, a3, ratio(t, t1, t3)), ratio(t, t1, t2));
  });
};

/** カメラの位置と向き */
export type Lens = [x: number, y: number, z: number, yaw: number, pitch: number];

/** その時刻の [x, y, z, yaw, pitch] (y は目の高さ)。keys は [tick, x, y, z, yaw, pitch] の並び。端より外では、端のまま止まる */
export const cameraAt = (keys: ReadonlyArray<ReadonlyArray<number>>, tick: number): Lens => {
  const at = (k: ReadonlyArray<number>): Lens => [k[1]!, k[2]! + EYE, k[3]!, k[4]!, k[5]!];
  const i = keys.findLastIndex((k) => k[0]! <= tick);
  if (i < 0) return at(keys[0]!);
  if (i === keys.length - 1 || keys[i]![0] === tick) return at(keys[i]!);
  const four = [keys[Math.max(0, i - 1)]!, keys[i]!, keys[i + 1]!, keys[Math.min(keys.length - 1, i + 2)]!];
  const times = [1, 2, 3].map((n) => four[n]![0]! - four[n - 1]![0]!);
  const amount = (tick - four[1]![0]!) / times[1]!;
  const place = four.map((k) => k.slice(1, 4));
  const [x, y, z] = spline(place, [1, 2, 3].map((n) => Math.sqrt(Math.hypot(...place[n]!.map((v, k) => v - place[n - 1]![k]!)))), times, amount);
  const [yaw, pitch] = [4, 5].map((k) => {
    const turns = [wrap(four[0]![k]!)];
    for (let n = 1; n < 4; n++) turns.push(turns[n - 1]! + wrap(four[n]![k]! - four[n - 1]![k]!));
    return spline(turns.map((v) => [v]), [1, 2, 3].map((n) => Math.sqrt(Math.abs(turns[n]! - turns[n - 1]!))), times, amount)[0];
  });
  return [x!, y! + EYE, z!, yaw!, pitch!];
};

/** カメラのキーフレーム */
export type Key = [tick: number, ...Lens];

/** a から b までのカメラを、間をまっすぐつなげばよい [tick, x, y, z, yaw, pitch] の並びにする。ずれは 0.05 ブロックと 0.1 度まで */
export const cameraKeys = (keys: ReadonlyArray<ReadonlyArray<number>>, a: number, b: number): ReadonlyArray<Key> => {
  const all = Array.from({ length: b - a + 1 }, (_, i): Key => [a + i, ...cameraAt(keys, a + i)]);
  // 向きは、360 度をまたいでも続くようにする
  for (let i = 1; i < all.length; i++) all[i]![4] = all[i - 1]![4] + wrap(all[i]![4] - all[i - 1]![4]);
  const out = [all[0]!];
  for (let from = 0; from < all.length - 1;) {
    let to = from + 1;
    const fits = (end: number): boolean => {
      for (let i = from + 1; i < end; i++) {
        for (let k = 1; k < 6; k++) if (Math.abs(lerp(all[from]![k]!, all[end]![k]!, (i - from) / (end - from)) - all[i]![k]!) > (k < 4 ? 0.05 : 0.1)) return false;
      }
      return true;
    };
    while (to + 1 < all.length && fits(to + 1)) to++;
    out.push(all[to]!);
    from = to;
  }
  return out;
};
