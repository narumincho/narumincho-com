// 曲と効果音を作るための、小さなシンセサイザー。楽器はすべて計算で作り、録音した音は使わない。
// 曲を配る代わりにブラウザの中で合成するので、軽さを優先した計算にしている
export const RATE = 44100;
const TAU = Math.PI * 2;
/** 揺れや明るさなど、ゆっくり変わるものを計算し直す間隔 [標本] */
const STEP = 32;

export type Wave = Float32Array<ArrayBuffer>;
export type Sides = [Wave, Wave];
/** 音の高さのある楽器。高さ [Hz], 長さ [秒], 強さ 0〜1 から波形を作る */
type Instrument = (f: number, length: number, power: number) => Wave;
type Drum = (power: number) => Wave;

/** 毎回同じ曲になるように、決まった並びの乱数を使う */
let seed = 1;
export const reseed = (n: number) => { seed = n; };
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const noise = () => random() * 2 - 1;

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 音名 (D4, Eb4, F#4) → MIDI の番号 */
export const midi = (name: string) => {
  const m = name.match(/^([A-G])([#b]?)(\d)$/);
  if (!m) throw new Error(`音名ではありません: ${name}`);
  return NAMES[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
};
export const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

const samples = (seconds: number) => Math.max(1, Math.round(seconds * RATE));
const exp = (t: number, half: number) => 2 ** (-t / half);
/** half 秒ごとに半分になる値。呼ぶたびに 1 標本進む */
const decay = (half: number) => {
  const k = exp(1 / RATE, half);
  let v = 1 / k;
  return () => (v *= k);
};
/** 立ち上がりと、止めたあとの消え方 */
const gate = (t: number, length: number, attack: number, release: number) => {
  const up = t < attack ? t / attack : 1;
  if (t < length) return up;
  const rest = 1 - (t - length) / release;
  return rest > 0 ? up * rest * rest : 0;
};

const SIZE = 4096;
/** 倍音の強さ (低いほうから) を足し合わせた、1 周分の波形 */
const cycle = (harmonics: readonly number[]) =>
  Float64Array.from({ length: SIZE + 1 }, (_, i) => harmonics.reduce((v, a, k) => v + a * Math.sin((TAU * (k + 1) * i) / SIZE), 0));
/** 波形の、位相 x (1 周で 1) のところ */
const look = (table: Float64Array, x: number) => {
  const p = (x - Math.floor(x)) * SIZE;
  const i = p | 0;
  const a = table[i]!;
  return a + (table[i + 1]! - a) * (p - i);
};
const SINE = cycle([1]);
const sine = (x: number) => look(SINE, x);

/** 2 次のフィルター (RBJ)。cutoff は時刻によって変えられる */
const biquad = (type: "low" | "high" | "band", cutoff: number, q = 0.707) => {
  // 数の配列に入れておくと、変数に入れるより速い
  const s = new Float64Array(9);
  let last = -1;
  return (x: number, f = cutoff) => {
    if (Math.abs(f - last) > last * 0.004 || last < 0) {
      last = f;
      const w = TAU * Math.min(0.45, f / RATE);
      const [sin, cos] = [Math.sin(w), Math.cos(w)];
      const alpha = sin / (2 * q);
      const [b0, b1, b2] = type === "low" ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : type === "high" ? [(1 + cos) / 2, -1 - cos, (1 + cos) / 2] : [alpha, 0, -alpha];
      s.set([b0, b1, b2, -2 * cos, 1 - alpha].map((v) => v / (1 + alpha)));
    }
    const y = s[0]! * x + s[1]! * s[5]! + s[2]! * s[6]! - s[3]! * s[7]! - s[4]! * s[8]!;
    s[6] = s[5]!;
    s[5] = x;
    s[8] = s[7]!;
    s[7] = y;
    return y;
  };
};

const render = (seconds: number, f: (t: number, i: number) => number): Wave => {
  const out = new Float32Array(samples(seconds));
  for (let i = 0; i < out.length; i++) out[i] = f(i / RATE, i);
  return out;
};

// ---------- 音の高さのある楽器

/** 弦をはじく音 (Karplus-Strong)。sustain は響く長さ [秒]、bright は音の硬さ */
const pluck = ({ sustain, bright, pick, body, mute }: Record<"sustain" | "bright" | "pick" | "body" | "mute", number>): Instrument => (f, length, power) => {
  const delay = RATE / f;
  const soft = 0.5;
  const n = Math.floor(delay - soft - 0.2);
  const rest = delay - soft - n;
  const c = (1 - rest) / (1 + rest);
  const tone = biquad("low", Math.min(14000, bright * (0.6 + power * 0.7)));
  const burst = Float32Array.from({ length: n }, () => tone(noise()));
  const at = Math.max(1, Math.round(n * pick));
  const line = burst.map((v, i) => v - burst[(i + at) % n]!);
  const loss = 0.001 ** (1 / (f * sustain * (220 / f) ** 0.35));
  const box = biquad("band", 230, 1.2);
  let [k, old, ax, ay] = [0, 0, 0, 0];
  return render(Math.min(sustain, length + mute * 3), (t) => {
    const x = line[k]!;
    const low = loss * (soft * x + (1 - soft) * old);
    old = x;
    ay = c * low + ax - c * ay;
    ax = low;
    line[k] = ay;
    if (++k === n) k = 0;
    return (x + box(x) * body) * power * gate(t, length, 0.001, mute * 3) * 1.6;
  });
};

const marimba: Instrument = (f, _length, power) => {
  const size = Math.min(1.4, 0.35 * (440 / f) ** 0.6);
  const [a, b, c] = [decay(size * 0.45), decay(size * 0.09), decay(0.012)];
  return render(size * 5, (t) => power * Math.min(1, t / 0.002) * (sine(f * t) * a() + 0.28 * sine(f * 3.94 * t) * b() + 0.1 * sine(f * 9.2 * t) * c()) * 0.75);
};

/** 倍音の強さを決めて鳴らす、息の楽器 */
const reed = ({ harmonics, breath, attack = 0.04 }: { harmonics: number[]; breath: number; attack?: number }): Instrument => (f, length, power) => {
  const air = biquad("band", Math.min(9000, f * 3), 0.8);
  const wave = cycle(harmonics.filter((_, k) => f * (k + 1) < 12000));
  let [phase, speed] = [0, 0];
  return render(length + 0.12, (t, i) => {
    if (i % STEP === 0) speed = (f * (1 + 0.003 * Math.min(1, Math.max(0, t - 0.25) * 3) * sine(5.2 * t) - 0.02 * exp(t, 0.018))) / RATE;
    phase += speed;
    return power * gate(t, length, attack, 0.12) * (look(wave, phase) + air(noise()) * breath);
  });
};

const SHAKUHACHI = cycle([0.62, 0.2, 0.09]);
/** 尺八。下からしゃくり上げて、息の音が混ざる */
const shakuhachi: Instrument = (f, length, power) => {
  const [air, hiss, puff] = [biquad("band", f * 2, 1.5), biquad("band", 4200, 0.7), decay(0.03)];
  let [phase, speed, shake] = [0, 0, 1];
  return render(length + 0.25, (t, i) => {
    if (i % STEP === 0) {
      const deep = Math.min(1, Math.max(0, t - 0.35) * 1.4);
      const wave = sine(4.6 * t);
      speed = (f * (1 + 0.009 * deep * wave - 0.055 * exp(t, 0.035))) / RATE;
      shake = 1 - 0.12 * deep * (0.5 + 0.5 * wave);
    }
    phase += speed;
    const wind = noise();
    return power * gate(t, length, 0.09, 0.25) * shake * (look(SHAKUHACHI, phase) + air(wind) * 0.32 + hiss(wind) * (0.05 + 0.3 * puff()));
  });
};
const FLUTE = cycle([0.6, 0.24, 0.08]);
const flute: Instrument = (f, length, power) => {
  const air = biquad("band", f * 2, 1);
  let [phase, speed] = [0, 0];
  return render(length + 0.1, (t, i) => {
    if (i % STEP === 0) speed = (f * (1 + 0.005 * Math.min(1, Math.max(0, t - 0.2) * 3) * sine(5.4 * t) - 0.02 * exp(t, 0.012))) / RATE;
    phase += speed;
    return power * gate(t, length, 0.03, 0.1) * (look(FLUTE, phase) + air(noise()) * 0.14);
  });
};

/** 弦楽器や金管の合奏。少しずつ高さのずれたのこぎり波を重ねる */
const ensemble = ({ voices, spread, attack, release, low, high, swell, fall = 0 }: Record<"voices" | "spread" | "attack" | "release" | "low" | "high" | "swell", number> & { fall?: number }): Instrument => (f, length, power) => {
  const list = Array.from({ length: voices }, (_, i) => ({ f: f * 2 ** ((((i / (voices - 1)) * 2 - 1) * spread) / 1200), rate: 4.6 + random(), at: random() }));
  const phases = Float64Array.from(list, random);
  const speeds = new Float64Array(voices);
  const filter = biquad("low", low, 0.8);
  const thin = biquad("high", f * 0.7, 0.7);
  const size = (power * 0.5) / voices ** 0.7;
  const top = high * (0.4 + 0.6 * power) - low;
  const falling = fall ? decay(fall) : undefined;
  let cutoff = low;
  return render(length + release, (t, i) => {
    if (i % STEP === 0) {
      const deep = 0.0022 * Math.min(1, t * 2);
      for (const [k, e] of list.entries()) speeds[k] = (e.f * (1 + deep * sine(e.rate * t + e.at))) / RATE;
      cutoff = low + top * Math.min(1, t / swell) * (fall && t > swell ? exp(t - swell, fall) : 1);
    }
    let v = 0;
    for (let k = 0; k < voices; k++) {
      const d = speeds[k]!;
      let p = phases[k]! + d;
      if (p >= 1) p -= 1;
      phases[k] = p;
      v += 2 * p - 1;
      // 角を丸めて、折り返しの雑音を消す
      if (p < d) v += (1 - p / d) ** 2;
      else if (p > 1 - d) v -= ((p - 1) / d + 1) ** 2;
    }
    const shape = gate(t, length, attack, release) * (falling ? 0.25 + 0.75 * falling() : 1);
    return thin(filter(v * shape * size, cutoff));
  });
};

export const instruments = {
  koto: pluck({ sustain: 2.8, bright: 5200, pick: 0.13, body: 0.5, mute: 0.4 }),
  pizz: pluck({ sustain: 0.55, bright: 2200, pick: 0.3, body: 1.2, mute: 0.12 }),
  shamisen: pluck({ sustain: 0.5, bright: 9000, pick: 0.06, body: 1, mute: 0.1 }),
  bass: pluck({ sustain: 1.3, bright: 900, pick: 0.35, body: 0.4, mute: 0.15 }),
  marimba,
  clarinet: reed({ harmonics: [0.6, 0.02, 0.3, 0.03, 0.16, 0.04, 0.08, 0.03, 0.03], breath: 0.05 }),
  bassoon: reed({ harmonics: [0.3, 0.42, 0.4, 0.22, 0.12, 0.1, 0.06, 0.04, 0.03], breath: 0.04, attack: 0.025 }),
  shakuhachi,
  flute,
  strings: ensemble({ voices: 6, spread: 14, attack: 0.14, release: 0.35, low: 700, high: 3200, swell: 0.3 }),
  pad: ensemble({ voices: 6, spread: 18, attack: 0.5, release: 0.9, low: 400, high: 1300, swell: 0.9 }),
  spiccato: ensemble({ voices: 4, spread: 12, attack: 0.006, release: 0.07, low: 900, high: 4200, swell: 0.012, fall: 0.09 }),
  brass: ensemble({ voices: 4, spread: 8, attack: 0.03, release: 0.12, low: 380, high: 3000, swell: 0.07 }),
  stab: ensemble({ voices: 6, spread: 16, attack: 0.004, release: 0.18, low: 700, high: 6000, swell: 0.015, fall: 0.14 }),
} satisfies Record<string, Instrument>;

// ---------- 打楽器
const drum = (f: number, bend: number, half: number, slap: number, click: number): Drum => (power) => {
  const skin = biquad("low", slap, 0.7);
  const [drop, a, b, c] = [decay(0.014), decay(half), decay(half * 0.4), decay(0.018)];
  let phase = 0;
  return render(half * 9, (t) => {
    phase += (f * (1 + bend * drop())) / RATE;
    return power * Math.min(1, t / 0.0015) * (sine(phase) * a() + 0.35 * sine(phase * 1.59) * b() + skin(noise()) * click * c());
  });
};
const dust = (type: "high" | "band", f: number, q: number, attack: number, half: number): Drum => (power) => {
  const [filter, fall] = [biquad(type, f, q), decay(half)];
  return render(attack + half * 9, (t) => power * filter(noise()) * (t < attack ? t / attack : fall()));
};
/** list は [高さ, 大きさ, 響く長さの割合] */
const tones = (list: [number, number, number?][], half: number): Drum => (power) => {
  const parts = list.map(([f, a, h = 1]) => ({ f, a, fall: decay(half * h) }));
  return render(half * 9, (t) => {
    let v = 0;
    for (const e of parts) v += e.a * sine(e.f * t) * e.fall();
    return power * Math.min(1, t / 0.0008) * v;
  });
};
const both = (...list: Drum[]): Drum => (power) => {
  const waves = list.map((f) => f(power));
  const out = new Float32Array(Math.max(...waves.map((w) => w.length)));
  for (const w of waves) for (let i = 0; i < w.length; i++) out[i]! += w[i]!;
  return out;
};
export const drums = {
  taiko: drum(62, 1.1, 0.16, 520, 1.6),
  tom: drum(118, 0.8, 0.09, 900, 1.2),
  shime: both(drum(330, 0.25, 0.028, 3500, 0.9), tones([[660, 0.2], [990, 0.1]], 0.02)),
  kick: drum(50, 2.6, 0.07, 1500, 0.7),
  heart: drum(46, 0.7, 0.06, 260, 0.6),
  snare: both(dust("band", 2600, 0.6, 0.001, 0.045), drum(185, 0.5, 0.035, 2000, 0.2)),
  hat: dust("high", 7800, 0.8, 0.0005, 0.012),
  shaker: dust("band", 6800, 1.1, 0.018, 0.016),
  brush: dust("band", 3600, 0.5, 0.02, 0.035),
  clap: both(dust("band", 1500, 1, 0.001, 0.03), dust("band", 1100, 1.4, 0.022, 0.02)),
  block: tones([[620, 0.7], [1010, 0.3, 0.7]], 0.02),
  /** 拍子木 */
  hyoshigi: tones([[1720, 0.6], [2890, 0.4, 0.7], [4300, 0.2, 0.4]], 0.028),
  tick: tones([[3100, 0.5], [4700, 0.3, 0.5]], 0.006),
  tock: tones([[2350, 0.5], [3600, 0.3, 0.5]], 0.007),
  /** 鉦 */
  kane: tones([[2093, 0.3], [2960, 0.25, 0.7], [4180, 0.2, 0.5], [5530, 0.12, 0.4]], 0.09),
  cymbal: both(dust("high", 5200, 0.6, 0.002, 0.42), tones([[3210, 0.05], [4770, 0.05], [6310, 0.04]], 0.3)),
  /** だんだん大きくなるシンバル */
  swell: (power) => {
    const filter = biquad("high", 4200, 0.6);
    return render(1.9, (t) => power * filter(noise()) * (t < 1.75 ? (t / 1.75) ** 2.6 : Math.max(0, 1 - (t - 1.75) / 0.15)));
  },
} satisfies Record<string, Drum>;

/**
 * 角笛。calls は [始まり, 長さ, 音の高さ (Hz), 次に上がり下がりする高さ?] の一覧。
 * 吹き始めは低くこもり、息が入るにつれて倍音が増える
 */
export const horn = (seconds: number, calls: [number, number, number, number?][]): Wave => {
  const out = new Float32Array(samples(seconds));
  for (const [start, length, f0, f1 = f0] of calls) {
    for (const detune of [0.9988, 1.0012]) {
      const breath = biquad("band", 900, 0.6);
      const puff = decay(0.04);
      const weights = new Float64Array(23);
      let [phase, speed, count] = [random(), 0, 0];
      const wave = render(length + 0.5, (t, i) => {
        const level = Math.min(1, t / 0.09) * (0.72 + 0.28 * sine(Math.min(1, t / length) / 2)) * gate(t, length, 0, 0.5);
        if (i % STEP === 0) {
          const up = 1 / (1 + Math.exp(-(t - length * 0.22) / 0.035));
          const f = (f0 + (f1 - f0) * up) * detune * (1 - 0.06 * exp(t, 0.05) + 0.004 * sine(4.8 * t) * Math.min(1, t));
          speed = f / RATE;
          const bright = 1.75 - 0.75 * level * Math.min(1, t / 0.35);
          count = Math.min(22, Math.floor(7000 / f));
          for (let k = 1; k <= count; k++) {
            // 筒の響きやすいところ (450 Hz と 1300 Hz のあたり) を強める
            const body = 0.45 + Math.exp(-(((k * f - 450) / 320) ** 2)) + 0.55 * Math.exp(-(((k * f - 1300) / 420) ** 2));
            weights[k] = body / k ** bright;
          }
        }
        phase += speed;
        let v = 0;
        for (let k = 1; k <= count; k++) v += weights[k]! * sine(k * phase + (k * k * 0.3) / TAU);
        return level * (v * 0.3 + breath(noise()) * (0.05 + 0.25 * puff()));
      });
      const at = samples(start);
      for (let i = 0; i < wave.length && at + i < out.length; i++) out[at + i]! += wave[i]!;
    }
  }
  return out;
};

// ---------- 混ぜる
/** 残響 (Freeverb の形) の、左右どちらか。spread だけ長さを変えると、左右に広がって聞こえる */
const reverb = (input: Wave, room: number, damp: number, spread: number): Wave => {
  const out = new Float32Array(input.length);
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
  return out;
};
/** 繰り返す曲で、始まりに残しておく前の周の響き [秒] */
const TAIL = 4;

/** 録音の卓。loop なら、終わりからはみ出した響きを始まりへ回して、切れ目なく繰り返せるようにする */
export class Mixer {
  readonly #length: number;
  readonly #loop: boolean;
  readonly #dry: Sides;
  readonly #send: Wave;
  constructor(seconds: number, loop: boolean) {
    this.#length = samples(seconds);
    this.#loop = loop;
    this.#dry = [new Float32Array(this.#length), new Float32Array(this.#length)];
    this.#send = new Float32Array(this.#length);
  }
  /** at は始まり [秒]、pan は -1 (左) 〜 1 (右)、wet は残響へ送る量 */
  add(wave: Wave, at: number, gain: number, pan = 0, wet = 0.2) {
    const n = this.#length;
    const [left, right] = this.#dry;
    const send = this.#send;
    const [l, r, w] = [Math.cos(((pan + 1) * Math.PI) / 4) * gain, Math.sin(((pan + 1) * Math.PI) / 4) * gain, gain * wet];
    let k = Math.round(at * RATE);
    if (this.#loop) k = ((k % n) + n) % n;
    for (let i = Math.max(0, -k); i < wave.length; ) {
      const end = Math.min(wave.length, n - k);
      for (; i < end; i++) {
        const v = wave[i]!;
        left[k + i]! += v * l;
        right[k + i]! += v * r;
        send[k + i]! += v * w;
      }
      if (!this.#loop) return;
      k -= n;
    }
  }
  /** 残響をかけて、左右の波形にする */
  finish({ room = 0.84, damp = 0.35, drive = 1 } = {}): Sides {
    const before = this.#loop ? samples(TAIL) : 0;
    const input = new Float32Array(before + this.#length);
    input.set(this.#send.subarray(this.#length - before));
    input.set(this.#send, before);
    const side = (dry: Wave, spread: number) => {
      const wet = reverb(input, room, damp, spread);
      const cut = biquad("high", 32);
      for (let i = 0; i < before; i++) cut(dry[this.#length - before + i]! + wet[i]!);
      return dry.map((v, i) => Math.tanh(cut(v + wet[before + i]!) * drive));
    };
    return [side(this.#dry[0], 0), side(this.#dry[1], 23)];
  }
}

/** 強さの段階の数。同じ高さ・長さ・強さの音は、1 度だけ作って使い回す */
const LEVELS = 8;
interface Part {
  /** 始まる小節 */
  from?: number;
  gain?: number;
  pan?: number;
  wet?: number;
}

/** 曲を書くための台。長さの単位は拍 */
export class Song {
  readonly #beat: number;
  readonly #swing: number;
  readonly #made = new Map<string, Wave>();
  readonly mixer: Mixer;
  constructor({ tempo, bars, swing = 0 }: { tempo: number; bars: number; swing?: number }) {
    this.#beat = 60 / tempo;
    this.#swing = swing;
    this.mixer = new Mixer(bars * 4 * this.#beat, true);
  }
  /** 拍 → 秒。swing は、8 分音符の裏をどれだけ遅らせるか */
  time(beat: number) {
    const f = beat - Math.floor(beat);
    const s = this.#swing;
    return (Math.floor(beat) + (f < 0.5 ? f * (1 + s) : 0.5 * (1 + s) + (f - 0.5) * (1 - s))) * this.#beat;
  }
  /** 強さを段階に分けて音を作り、残りは音量で合わせる */
  #add(key: string, power: number, make: Drum, at: number, gain: number, pan: number, wet: number) {
    const level = Math.max(1, Math.round(power * LEVELS)) / LEVELS;
    const name = `${key} ${level}`;
    const wave = this.#made.get(name) ?? make(level);
    this.#made.set(name, wave);
    this.mixer.add(wave, at, (gain * power) / level, pan, wet);
  }
  /**
   * 音を並べる。1 つの区切りが unit 拍で、_ は前の音を伸ばし、- は休み、+ は重ね、! は強く、, は弱く。
   * bars は小節ごとの文字、shift は高さのずれ [半音]、wide は重ねた音の左右の広がり
   */
  play(instrument: keyof typeof instruments, bars: string[], { from = 0, unit = 0.5, gain = 0.3, pan = 0, wet = 0.2, power = 0.7, legato = 0.95, shift = 0, wide = 0 }: Part & { unit?: number; power?: number; legato?: number; shift?: number; wide?: number }) {
    const make = instruments[instrument];
    bars.forEach((text, n) => {
      const tokens = text.split(/\s+/).filter(Boolean);
      if (tokens.length * unit !== 4) throw new Error(`${instrument} の ${from + n + 1} 小節目の長さが違います: ${text}`);
      tokens.forEach((token, i) => {
        if (token === "-" || token === "_") return;
        let last = i + 1;
        while (tokens[last] === "_") last++;
        const start = this.time((from + n) * 4 + i * unit) + (random() - 0.5) * 0.008;
        const length = (last - i) * unit * this.#beat * legato;
        const strong = Math.min(1, power * (token.endsWith("!") ? 1.3 : token.endsWith(",") ? 0.6 : 1) * (0.94 + random() * 0.12));
        const notes = token.replace(/[!,]$/, "").split("+");
        notes.forEach((name, k) => {
          const note = midi(name) + shift;
          const place = pan + (notes.length > 1 ? (k / (notes.length - 1) - 0.5) * wide : 0);
          this.#add(`${instrument} ${note} ${length}`, strong, (level) => make(hertz(note), length, level), start, gain, place, wet);
        });
      });
    });
  }
  /** 打楽器。x 強, o 中, . 弱, - 休み */
  beatOn(name: keyof typeof drums, bars: string[], { from = 0, gain = 0.3, pan = 0, wet = 0.15 }: Part) {
    bars.forEach((text, n) => {
      const hits = text.replace(/\s+/g, "");
      [...hits].forEach((c, i) => {
        const power = { x: 1, o: 0.65, ".": 0.35 }[c];
        if (power === undefined) return;
        this.#add(name, power * (0.93 + random() * 0.14), drums[name], this.time((from + n + i / hits.length) * 4) + (random() - 0.5) * 0.005, gain, pan, wet);
      });
    });
  }
}
