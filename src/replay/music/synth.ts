// 曲と効果音を作るための、小さなシンセサイザー。楽器はすべて計算で作り、録音した音は使わない。
// 曲を配る代わりにブラウザの中で合成するので、軽さを優先した計算にしている
import { map2 } from "../../lib/tuple.ts";

export const RATE = 44100;
const TAU = Math.PI * 2;
/** 揺れや明るさなど、ゆっくり変わるものを計算し直す間隔 [標本] */
export const STEP = 32;

export type Wave = Float32Array<ArrayBuffer>;
export type Sides = [Wave, Wave];
/** 音の高さのある楽器。高さ [Hz], 長さ [秒], 強さ 0〜1 から波形を作る。from があれば、その高さから息や弓を切らずになめらかに移る */
export type Instrument = (f: number, length: number, power: number, from?: number) => Wave;
export type Drum = (power: number) => Wave;

/** 毎回同じ曲になるように、決まった並びの乱数を使う */
let seed = 1;
export const reseed = (n: number) => { seed = n; };
export const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
export const noise = () => random() * 2 - 1;

export const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export const samples = (seconds: number) => Math.max(1, Math.round(seconds * RATE));
export const exp = (t: number, half: number) => 2 ** (-t / half);
/** half 秒ごとに半分になる値。呼ぶたびに 1 標本進む */
export const decay = (half: number) => {
  const k = exp(1 / RATE, half);
  let v = 1 / k;
  return () => (v *= k);
};
/** 立ち上がりと、止めたあとの消え方 */
export const gate = (t: number, length: number, attack: number, release: number) => {
  const up = t < attack ? t / attack : 1;
  if (t < length) return up;
  const rest = 1 - (t - length) / release;
  return rest > 0 ? up * rest * rest : 0;
};

/** 前の音 from から f へ移るときの、高さの割合。だんだん 1 になる。half は、残りの差が半分になるまでの長さ [秒] */
export const slide = (f: number, from: number | undefined, half = 0.022) => {
  const bend = from ? Math.log2(from / f) : 0;
  return (t: number) => (bend ? 2 ** (bend * exp(t, half)) : 1);
};

const SIZE = 4096;
/** 倍音の強さ (低いほうから) を足し合わせた、1 周分の波形 */
export const cycle = (harmonics: ReadonlyArray<number>) =>
  Float64Array.from({ length: SIZE + 1 }, (_, i) => harmonics.reduce((v, a, k) => v + a * Math.sin((TAU * (k + 1) * i) / SIZE), 0));
/** 波形の、位相 x (1 周で 1) のところ */
export const look = (table: Float64Array, x: number) => {
  const p = (x - Math.floor(x)) * SIZE;
  const i = p | 0;
  const a = table[i]!;
  return a + (table[i + 1]! - a) * (p - i);
};
const SINE = cycle([1]);
export const sine = (x: number) => look(SINE, x);

/** 2 次のフィルター (RBJ)。cutoff は時刻によって変えられる */
export const biquad = (type: "low" | "high" | "band", cutoff: number, q = 0.707) => {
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

export const render = (seconds: number, f: (t: number, i: number) => number): Wave => {
  const out = new Float32Array(samples(seconds));
  for (let i = 0; i < out.length; i++) out[i] = f(i / RATE, i);
  return out;
};

// ---------- 音の高さのある楽器

/** 弦をはじく音 (Karplus-Strong)。sustain は響く長さ [秒]、bright は音の硬さ */
export const pluck = ({ sustain, bright, pick, body, mute }: Record<"sustain" | "bright" | "pick" | "body" | "mute", number>): Instrument => (f, length, power) => {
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

/** list は [高さの割合, 大きさ, 響く長さの割合]。size は 440 Hz で音が半分になるまでの長さ [秒] */
const struck = (list: ReadonlyArray<[number, number, number]>, size: number): Instrument => (f, length, power) => {
  const half = size * (440 / f) ** 0.5;
  const parts = list.filter(([r]) => f * r < 16000).map(([r, a, h], i) => ({ f: f * r, a: a * (i ? 0.5 + power * 0.7 : 1), fall: decay(half * h) }));
  return render(Math.min(half * 8, length + 1.6), (t) => {
    let v = 0;
    for (const e of parts) v += e.a * sine(e.f * t) * e.fall();
    return v * power * Math.min(1, t / 0.0012) * gate(t, length, 0, 1.6);
  });
};

/** 倍音の強さを決めて鳴らす、息の楽器 */
export const reed = ({ harmonics, breath, attack = 0.04 }: { harmonics: ReadonlyArray<number>; breath: number; attack?: number }): Instrument => (f, length, power, from) => {
  const air = biquad("band", Math.min(9000, f * 3), 0.8);
  const wave = cycle(harmonics.filter((_, k) => f * (k + 1) < 12000));
  const [bend, scoop] = [slide(f, from), from ? 0 : 0.02];
  let [phase, speed] = [0, 0];
  return render(length + 0.12, (t, i) => {
    if (i % STEP === 0) speed = (f * (1 + 0.003 * Math.min(1, Math.max(0, t - 0.25) * 3) * sine(5.2 * t) - scoop * exp(t, 0.018)) * bend(t)) / RATE;
    phase += speed;
    return power * gate(t, length, attack, 0.12) * (look(wave, phase) + air(noise()) * breath);
  });
};

const SHAKUHACHI = cycle([0.62, 0.2, 0.09]);
/** 尺八。下からしゃくり上げて、息の音が混ざる */
const shakuhachi: Instrument = (f, length, power, from) => {
  const [air, hiss, puff] = [biquad("band", f * 2, 1.5), biquad("band", 4200, 0.7), decay(0.03)];
  const [bend, scoop, attack] = from ? [slide(f, from), 0, 0.05] : [slide(f, from), 0.055, 0.09];
  let [phase, speed, shake] = [0, 0, 1];
  return render(length + 0.25, (t, i) => {
    if (i % STEP === 0) {
      const deep = Math.min(1, Math.max(0, t - 0.35) * 1.4);
      const wave = sine(4.6 * t);
      speed = (f * (1 + 0.009 * deep * wave - scoop * exp(t, 0.035)) * bend(t)) / RATE;
      shake = 1 - 0.12 * deep * (0.5 + 0.5 * wave);
    }
    phase += speed;
    const wind = noise();
    return power * gate(t, length, attack, 0.25) * shake * (look(SHAKUHACHI, phase) + air(wind) * 0.32 + hiss(wind) * (0.05 + (from ? 0.06 : 0.3) * puff()));
  });
};
const FLUTE = cycle([0.6, 0.24, 0.08]);
const flute: Instrument = (f, length, power, from) => {
  const air = biquad("band", f * 2, 1);
  const [bend, scoop] = [slide(f, from), from ? 0 : 0.02];
  let [phase, speed] = [0, 0];
  return render(length + 0.1, (t, i) => {
    if (i % STEP === 0) speed = (f * (1 + 0.005 * Math.min(1, Math.max(0, t - 0.2) * 3) * sine(5.4 * t) - scoop * exp(t, 0.012)) * bend(t)) / RATE;
    phase += speed;
    return power * gate(t, length, 0.03, 0.1) * (look(FLUTE, phase) + air(noise()) * 0.14);
  });
};

/** 少しずつ高さのずれたのこぎり波を重ねて、大勢で弾いているように聞かせる */
export const crowd = (f: number, voices: number, spread: number, from?: number) => {
  const list = Array.from({ length: voices }, (_, i) => ({ f: f * 2 ** ((((i / (voices - 1)) * 2 - 1) * spread) / 1200), rate: 4.6 + random(), at: random() }));
  const phases = Float64Array.from(list, random);
  const speeds = new Float64Array(voices);
  const bend = slide(f, from);
  return (t: number, i: number) => {
    if (i % STEP === 0) {
      const [deep, b] = [0.0022 * Math.min(1, t * 2), bend(t)];
      for (const [k, e] of list.entries()) speeds[k] = (e.f * b * (1 + deep * sine(e.rate * t + e.at))) / RATE;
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
    return v;
  };
};
/** 弦楽器や金管の合奏。body は胴の響きの強さ、tremolo は弓を細かく返す速さ */
export const ensemble = ({ voices, spread, attack, release, low, high, swell, fall = 0, body = 0, tremolo = 0 }: Record<"voices" | "spread" | "attack" | "release" | "low" | "high" | "swell", number> & { fall?: number; body?: number; tremolo?: number }): Instrument => (f, length, power, from) => {
  const saws = crowd(f, voices, spread, from);
  const filter = biquad("low", low, 0.8);
  const thin = biquad("high", f * 0.7, 0.7);
  const [box, bridge] = [biquad("band", 480, 1.1), biquad("band", 2700, 1)];
  const size = (power * 0.5) / voices ** 0.7;
  const top = high * (0.4 + 0.6 * power) - low;
  const falling = fall ? decay(fall) : undefined;
  const rate = tremolo * (0.9 + random() * 0.2);
  const start = from ? Math.min(attack, 0.06) : attack;
  let [cutoff, shake] = [low, 1];
  return render(length + release, (t, i) => {
    if (i % STEP === 0) {
      const open = from ? 0.6 + 0.4 * Math.min(1, t / swell) : Math.min(1, t / swell);
      cutoff = low + top * open * (fall && t > swell ? exp(t - swell, fall) : 1);
      if (tremolo) shake = 0.55 + 0.45 * sine(rate * t);
    }
    const shape = gate(t, length, start, release) * shake * (falling ? 0.25 + 0.75 * falling() : 1);
    const v = thin(filter(saws(t, i) * shape * size, cutoff));
    return body ? v + (box(v) * 0.7 + bridge(v)) * body : v;
  });
};
/** 口を閉じぎみにした合唱。声の響きやすい高さだけを通す */
const choir: Instrument = (f, length, power, from) => {
  const saws = crowd(f, 5, 20, from);
  const [a, b, c] = [biquad("band", 430, 3.5), biquad("band", 820, 5), biquad("band", 2600, 6)];
  return render(length + 0.7, (t, i) => {
    const v = saws(t, i) * gate(t, length, from ? 0.12 : 0.35, 0.7) * power * 0.4;
    return a(v) + b(v) * 0.6 + c(v) * 0.12;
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
  strings: ensemble({ voices: 5, spread: 14, attack: 0.12, release: 0.35, low: 700, high: 3400, swell: 0.3, body: 0.35 }),
  cello: ensemble({ voices: 4, spread: 10, attack: 0.09, release: 0.25, low: 420, high: 2200, swell: 0.2, body: 0.5 }),
  tremolo: ensemble({ voices: 5, spread: 18, attack: 0.4, release: 0.5, low: 900, high: 3600, swell: 0.8, tremolo: 8.5, body: 0.3 }),
  pad: ensemble({ voices: 5, spread: 18, attack: 0.5, release: 0.9, low: 400, high: 1300, swell: 0.9 }),
  spiccato: ensemble({ voices: 4, spread: 12, attack: 0.006, release: 0.07, low: 900, high: 4200, swell: 0.012, fall: 0.09, body: 0.4 }),
  brass: ensemble({ voices: 4, spread: 8, attack: 0.03, release: 0.12, low: 380, high: 3000, swell: 0.07 }),
  stab: ensemble({ voices: 6, spread: 16, attack: 0.004, release: 0.18, low: 700, high: 6000, swell: 0.015, fall: 0.14 }),
  choir,
  /** 鉄琴 */
  bell: struck([[1, 0.6, 1], [2.76, 0.22, 0.35], [5.4, 0.12, 0.14], [8.93, 0.05, 0.06]], 0.42),
  timpani: struck([[1, 0.8, 1], [1.5, 0.4, 0.8], [1.98, 0.25, 0.6], [2.44, 0.15, 0.4], [0.62, 0.3, 0.12]], 0.13),
} satisfies Record<string, Instrument>;

// ---------- 打楽器
export const drum = (f: number, bend: number, half: number, slap: number, click: number): Drum => (power) => {
  const skin = biquad("low", slap, 0.7);
  const [drop, a, b, c] = [decay(0.014), decay(half), decay(half * 0.4), decay(0.018)];
  let phase = 0;
  return render(half * 9, (t) => {
    phase += (f * (1 + bend * drop())) / RATE;
    return power * Math.min(1, t / 0.0015) * (sine(phase) * a() + 0.35 * sine(phase * 1.59) * b() + skin(noise()) * click * c());
  });
};
export const dust = (type: "high" | "band", f: number, q: number, attack: number, half: number): Drum => (power) => {
  const [filter, fall] = [biquad(type, f, q), decay(half)];
  return render(attack + half * 9, (t) => power * filter(noise()) * (t < attack ? t / attack : fall()));
};
/** list は [高さ, 大きさ, 響く長さの割合] */
export const tones = (list: ReadonlyArray<[number, number, number?]>, half: number): Drum => (power) => {
  const parts = list.map(([f, a, h = 1]) => ({ f, a, fall: decay(half * h) }));
  return render(half * 9, (t) => {
    let v = 0;
    for (const e of parts) v += e.a * sine(e.f * t) * e.fall();
    return power * Math.min(1, t / 0.0008) * v;
  });
};
export const both = (...list: ReadonlyArray<Drum>): Drum => (power) => {
  const waves = list.map((f) => f(power));
  const out = new Float32Array(Math.max(...waves.map((w) => w.length)));
  for (const w of waves) for (let i = 0; i < w.length; i++) out[i]! += w[i]!;
  return out;
};
export const drums = {
  taiko: drum(62, 1.1, 0.16, 520, 1.6),
  /** 大太鼓 */
  odaiko: drum(46, 0.9, 0.3, 380, 1.3),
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

/** 息をのむ一撃の、金属がきしむような高い音。下からはね上がって、すぐに消える */
export const sting = (f: number, power: number): Wave => {
  const [bright, fall] = [decay(0.07), decay(0.1)];
  let [phase, speed] = [0, 0];
  return render(1, (t, i) => {
    if (i % 8 === 0) speed = (f * 2 ** (-0.5 * exp(t, 0.009)) * (1 + 0.006 * sine(27 * t))) / RATE;
    phase += speed;
    const edge = sine(phase * 1.504) * (0.12 + 0.55 * bright());
    return power * Math.min(1, t / 0.0015) * (t < 0.13 ? 1 : fall()) * (sine(phase + edge) + 0.4 * sine(phase * 2.003 + edge * 1.3)) * 0.6;
  });
};

interface Blow {
  at: number;
  length: number;
  f: number;
  /** 吹き始めの高さ */
  from: number;
  /** 倍音の強さ [dB]。低いほうから。書いていない高いところは、なだらかに弱くなる */
  tone: ReadonlyArray<number>;
  /** 吹き始めと、そのあと下がったところの大きさ [dB] */
  level: readonly [number, number];
  /** 混ざる息の量 */
  air?: number;
}
/**
 * ヤギの角笛。高さは揺れずにまっすぐ伸び、ぷつっと止まる。
 * 高さ・長さ・音色は、Minecraft の角笛を手元で測った値に合わせている (音のファイルは配れないので、計算で作る)
 */
export const horn = (seconds: number, list: ReadonlyArray<Blow>): Wave => {
  const out = new Float32Array(samples(seconds));
  for (const { at, length, f, from, tone, level, air = 0.012 } of list) {
    const last = tone.at(-1)!;
    const gains = Array.from({ length: Math.min(48, Math.floor(11000 / f)) }, (_, k) => 10 ** ((tone[k] ?? last - (k - tone.length) * 0.8) / 20));
    const size = Math.hypot(...gains);
    const table = Float64Array.from({ length: SIZE + 1 }, (_, i) => gains.reduce((v, a, k) => v + (a / size) * Math.sin((TAU * (k + 1) * i) / SIZE + k * k * 0.7), 0));
    const [breath, puff] = [biquad("band", 1500, 0.4), decay(0.05)];
    const [first, rest] = map2(level, (v) => 10 ** (v / 20));
    const bend = Math.log2(from / f);
    let [phase, speed, loud] = [0, 0, 0];
    const wave = render(length + 0.012, (t, i) => {
      if (i % STEP === 0) {
        speed = (f * 2 ** (bend * exp(t, 0.03)) * (1 + 0.0004 * sine(3.1 * t))) / RATE;
        loud = rest + (first - rest) * exp(t, 0.07);
      }
      phase += speed;
      return loud * gate(t, length, 0.02, 0.012) * (look(table, phase) + breath(noise()) * (air + 0.6 * puff()));
    });
    const start = samples(at);
    for (let i = 0; i < wave.length && start + i < out.length; i++) out[start + i]! += wave[i]!;
  }
  return out;
};
