// 楽器の音を混ぜ、残響をかけて、左右の波形にする
import { map2 } from "../../lib/tuple.ts";
import { biquad, RATE, type Sides, samples, type Wave } from "./synth.ts";

/** 音が壁に届いて返り始めるまで [秒] */
const BEFORE = 0.018;
/** はじめに返ってくる、いくつかの反射 [遅れ (標本), 大きさ]。左右で変えると、部屋の広さが感じられる */
const WALLS = [
  [[419, 0.34], [853, 0.26], [1307, 0.2], [1949, 0.15], [2791, 0.1]],
  [[533, 0.34], [761, 0.26], [1483, 0.2], [2111, 0.15], [2617, 0.1]],
] as const;
/** 残響 (Freeverb の形) の、左右どちらか。spread だけ長さを変えると、左右に広がって聞こえる */
const reverb = (input: Wave, room: number, damp: number, side: 0 | 1): Wave => {
  const out = new Float32Array(input.length);
  const spread = side * 23;
  for (const n of [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]) {
    const line = new Float32Array(n + spread);
    let [k, low] = [0, 0];
    for (let i = 0; i < out.length; i++) {
      const y = line[k]!;
      low = y * (1 - damp) + low * damp;
      line[k] = input[i]! * 0.03 + low * room;
      if (++k === line.length) k = 0;
      out[i]! += y;
    }
  }
  for (const n of [556, 441, 341, 225]) {
    const line = new Float32Array(n + spread);
    let k = 0;
    for (let i = 0; i < out.length; i++) {
      const [x, y] = [out[i]!, line[k]!];
      line[k] = x + y * 0.5;
      if (++k === line.length) k = 0;
      out[i] = y - x;
    }
  }
  for (const [late, size] of WALLS[side]) for (let i = late; i < out.length; i++) out[i]! += input[i - late]! * size;
  return out;
};

/** 繰り返す曲で、始まりに残しておく前の周の響き [秒] */
const TAIL = 4;
/** 大きさを測り直す間隔 [標本] */
const BLOCK = 64;
/** 仕上げの前にそろえる、曲全体の大きさ (2 乗平均の平方根) */
const LEVEL = 0.15;

/** 大きすぎるところを、なだらかに抑える。全体の音がまとまって聞こえる */
const glue = ([left, right]: Sides, drive: number) => {
  let sum = 0;
  for (let i = 0; i < left.length; i++) sum += left[i]! ** 2 + right[i]! ** 2;
  const gain = LEVEL / Math.sqrt(sum / left.length / 2);
  const count = Math.ceil(left.length / BLOCK);
  const loud = Float32Array.from({ length: count }, (_, k) => {
    let v = 0;
    for (let i = k * BLOCK; i < Math.min(left.length, (k + 1) * BLOCK); i++) v += left[i]! ** 2 + right[i]! ** 2;
    return Math.sqrt(v / BLOCK / 2) * gain;
  });
  const [up, down] = map2([0.01, 0.2], (s) => Math.exp(-BLOCK / (s * RATE)));
  let [now, old] = [0, 1];
  // 1 周目は、つなぎ目で効きぐあいが飛ばないようにするための空回し
  for (let k = -Math.round((RATE * 2) / BLOCK); k < count; k++) {
    const v = loud[(k + count) % count]!;
    const keep = v > now ? up : down;
    now = v + (now - v) * keep;
    const next = now > LEVEL * 1.25 ? ((LEVEL * 1.25) / now) ** 0.5 : 1;
    if (k >= 0) {
      for (let i = k * BLOCK, end = Math.min(left.length, i + BLOCK), j = 0; i < end; i++, j++) {
        const g = gain * (old + ((next - old) * j) / BLOCK);
        left[i] = Math.tanh(left[i]! * g * drive);
        right[i] = Math.tanh(right[i]! * g * drive);
      }
    }
    old = next;
  }
};

/** 録音の卓。loop なら、終わりからはみ出した響きを始まりへ回して、切れ目なく繰り返せるようにする */
export class Mixer {
  readonly #length: number;
  readonly #loop: boolean;
  readonly #dry: Sides;
  readonly #send: Wave;
  /** 沈みぐあい (0〜1)。BLOCK ごとに 1 つ */
  #dip: Float32Array | undefined;
  constructor(seconds: number, loop: boolean) {
    this.#length = samples(seconds);
    this.#loop = loop;
    this.#dry = [new Float32Array(this.#length), new Float32Array(this.#length)];
    this.#send = new Float32Array(this.#length);
  }
  /** at 秒のところで、duck を付けて足す音を沈ませ、back 秒かけて戻す。その音を足す前に呼ぶ */
  dip(at: number, back: number) {
    const size = Math.ceil(this.#length / BLOCK);
    const dip = (this.#dip ??= new Float32Array(size));
    const [start, count] = [Math.round((at * RATE) / BLOCK), Math.round((back * RATE) / BLOCK)];
    // ぷつっと鳴らないように、少し前から下げ始める
    for (let i = -4; i < count; i++) {
      const k = (((start + i) % size) + size) % size;
      const x = i / count;
      dip[k] = Math.max(dip[k]!, i < 0 ? (i + 5) / 5 : 1 - x * x * (3 - 2 * x));
    }
  }
  #put(to: Wave, wave: Wave, at: number, gain: number, duck: number) {
    const n = this.#length;
    let k = this.#loop ? ((at % n) + n) % n : at;
    for (let i = Math.max(0, -k); i < wave.length; ) {
      const end = Math.min(wave.length, n - k);
      const dip = duck ? this.#dip : undefined;
      if (dip) {
        for (; i < end; i++) {
          const p = (k + i) / BLOCK;
          const j = p | 0;
          const v = dip[j]!;
          to[k + i]! += wave[i]! * gain * (1 - duck * (v + ((dip[j + 1] ?? dip[0]!) - v) * (p - j)));
        }
      } else for (; i < end; i++) to[k + i]! += wave[i]! * gain;
      if (!this.#loop) return;
      k -= n;
    }
  }
  /** at は始まり [秒]、pan は -1 (左) 〜 1 (右)、wet は残響へ送る量、duck は dip で沈む深さ (0〜1) */
  add(wave: Wave, at: number, gain: number, pan = 0, wet = 0.2, duck = 0) {
    const k = Math.round(at * RATE);
    const angle = ((pan + 1) * Math.PI) / 4;
    // 遠いほうの耳には、少し遅れて届く
    const late = Math.round(pan * 16);
    this.#put(this.#dry[0], wave, k + Math.max(0, late), Math.cos(angle) * gain, duck);
    this.#put(this.#dry[1], wave, k + Math.max(0, -late), Math.sin(angle) * gain, duck);
    this.#put(this.#send, wave, k, gain * wet, duck);
  }
  /** 残響をかけて、左右の波形にする。air は高い音を足す量 */
  finish({ room = 0.84, damp = 0.35, drive = 1, air = 0 } = {}): Sides {
    const before = this.#loop ? samples(TAIL) : 0;
    const wait = samples(BEFORE);
    const input = new Float32Array(before + this.#length);
    // 残響に低い音が混ざると、もやもやする
    const [cutLow, cutHigh] = [biquad("high", 190), biquad("low", 7000)];
    for (let i = wait; i < input.length; i++) input[i] = cutHigh(cutLow(this.#send[(i - wait - before + this.#length) % this.#length]!));
    const side = (n: 0 | 1): Wave => {
      const dry = this.#dry[n];
      const wet = reverb(input, room, damp, n);
      const cut = biquad("high", 32);
      const high = biquad("high", 5200, 0.6);
      const out = new Float32Array(this.#length);
      for (let i = -before; i < out.length; i++) {
        const v = cut(dry[i < 0 ? i + out.length : i]! + wet[before + i]!);
        const w = air ? v + high(v) * air : v;
        if (i >= 0) out[i] = w;
      }
      return out;
    };
    const sides: Sides = [side(0), side(1)];
    if (this.#loop) glue(sides, drive);
    else for (const w of sides) for (let i = 0; i < w.length; i++) w[i] = Math.tanh(w[i]! * drive);
    return sides;
  }
}
