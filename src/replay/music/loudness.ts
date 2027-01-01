// 人の耳での大きさをそろえる (ITU-R BS.1770)
import { RATE, type Sides, type Wave } from "./synth.ts";

/** いちばん大きいところの上限 [dB] */
const PEAK = -1.5;

/** 耳の感じ方に合わせて、高い音を強め、とても低い音を弱めたものを 2 乗して、0.1 秒ごとに足す */
const energy = (wave: Wave): ReadonlyArray<number> => {
  const [k, q] = [Math.tan((Math.PI * 1681.974450955533) / RATE), 0.7071752369554196];
  const high = 10 ** (3.999843853973347 / 20);
  const mid = high ** 0.4996667741545416;
  const n = 1 + k / q + k * k;
  const [b0, b1, b2, a1, a2] = [(high + (mid * k) / q + k * k) / n, (2 * (k * k - high)) / n, (high - (mid * k) / q + k * k) / n, (2 * (k * k - 1)) / n, (1 - k / q + k * k) / n];
  const [l, r] = [Math.tan((Math.PI * 38.13547087602444) / RATE), 0.5003270373238773];
  const m = 1 + l / r + l * l;
  const [c1, c2] = [(2 * (l * l - 1)) / m, (1 - l / r + l * l) / m];
  const size = RATE / 10;
  const out: number[] = [];
  let [x1, x2, y1, y2, z1, z2, sum] = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < wave.length; i++) {
    const x = wave[i]!;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    const z = y - 2 * y1 + y2 - c1 * z1 - c2 * z2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    z2 = z1;
    z1 = z;
    sum += z * z;
    if ((i + 1) % size === 0) {
      out.push(sum / size);
      sum = 0;
    }
  }
  return out;
};
const level = (list: ReadonlyArray<number>) => -0.691 + 10 * Math.log10(list.reduce((a, b) => a + b, 0) / list.length);

/** 音の大きさ [LUFS]。静かなところは除いて平均する */
export const loudness = ([l, r]: Sides): number => {
  const [a, b] = [energy(l), energy(r)];
  const blocks = a.slice(3).map((_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[i + k]! + b[i + k]!, 0) / 4).filter((v) => level([v]) > -70);
  const floor = level(blocks) - 10;
  return level(blocks.filter((v) => level([v]) > floor));
};

/** 大きさを lufs にそろえる */
export const normalize = (sides: Sides, lufs: number): Sides => {
  let peak = 0;
  for (const w of sides) for (let i = 0; i < w.length; i++) peak = Math.max(peak, Math.abs(w[i]!));
  const gain = Math.min(10 ** ((lufs - loudness(sides)) / 20), 10 ** (PEAK / 20) / peak);
  for (const w of sides) for (let i = 0; i < w.length; i++) w[i]! *= gain;
  return sides;
};
