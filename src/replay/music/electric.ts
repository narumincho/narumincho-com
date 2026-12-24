// 電子楽器とドラムマシン。電子音の版 (electronic.ts) で使う
import { biquad, both, crowd, cycle, decay, type Drum, drum, dust, ensemble, exp, gate, type Instrument, look, noise, RATE, reed, render, sine, slide, STEP, tones, type Wave } from "./synth.ts";

/**
 * のこぎり波を、開いて閉じるフィルターに通す、昔ながらのシンセサイザー。強さは、音の大きさよりも、フィルターの開きぐあいに効く。
 * low と high はフィルターの動く幅 [Hz]、q は鋭さ、half は閉じる速さ、hold は閉じずに残る割合、fall は音の消える速さ、sub は混ぜるなめらかな低音の量、drive はひずみ
 */
const analog = ({ spread, low, high, q, half, hold = 0, fall = 0, release, sub = 0, drive = 0 }: { spread: number; low: number; high: number; q: number; half: number; hold?: number; fall?: number; release: number; sub?: number; drive?: number }): Instrument => (f, length, power, from) => {
  const saws = crowd(f, 2, spread, from);
  const filter = biquad("low", low, q);
  const bend = slide(f, from);
  // 高い音ほど、フィルターも高いところで動かす
  const track = Math.max(1, (f / 220) ** 0.5);
  const open = Math.log2(high / low) * (0.25 + 0.75 * power);
  const size = 0.4 + 0.6 * power;
  let [phase, speed, cutoff, body] = [0, 0, low, 1];
  return render(Math.min(length, fall ? fall * 9 : length) + release, (t, i) => {
    if (i % STEP === 0) {
      cutoff = low * track * 2 ** (open * (hold + (1 - hold) * exp(t, half)));
      if (fall) body = exp(t, fall);
      speed = (f * bend(t)) / RATE;
    }
    phase += speed;
    const v = filter(saws(t, i) * 0.3, cutoff) + sub * sine(phase) * 0.6;
    return (drive ? Math.tanh(v * drive) / drive ** 0.6 : v) * size * body * gate(t, length, 0.0015, release);
  });
};

/** 電気ピアノ。音の始めだけ、金属の棒をたたいた高い音が混ざる */
const epiano: Instrument = (f, length, power) => {
  const half = 0.85 * (261 / f) ** 0.45;
  const [body, bark, tine] = [decay(half), decay(half * 0.3), decay(0.045)];
  const top = Math.min(f * 14, 9000);
  return render(Math.min(half * 7, length + 0.3), (t) => {
    const push = (0.06 + 0.3 * power) * (0.35 + 0.65 * bark());
    return power * Math.min(1, t / 0.0025) * gate(t, length, 0, 0.3) * body() * (sine(f * t + push * sine(f * t)) * 0.6 + 0.1 * sine(f * 2.003 * t) + 0.09 * power * sine(top * t) * tine());
  });
};
/** ガラスをたたいたような、澄んだ音 */
const glass: Instrument = (f, length, power) => {
  const half = 0.5 * (523 / f) ** 0.4;
  const [body, shine] = [decay(half), decay(half * 0.35)];
  return render(Math.min(half * 8, length + 1.4), (t) => power * Math.min(1, t / 0.0015) * gate(t, length, 0, 1.4) * body() * (sine(f * t + 0.16 * power * shine() * sine(f * 3.51 * t)) * 0.6 + 0.12 * sine(f * 2 * t + 0.3)));
};
const SUB = cycle([0.8, 0.1, 0.05]);
/** 体で感じる低い音 */
const sub: Instrument = (f, length, power, from) => {
  const bend = slide(f, from, 0.03);
  let [phase, speed] = [0, 0];
  return render(length + 0.05, (t, i) => {
    if (i % STEP === 0) speed = (f * bend(t)) / RATE;
    phase += speed;
    return power * gate(t, length, 0.006, 0.05) * look(SUB, phase);
  });
};
/** 高さをずらした波がうなり合う、太い低音 */
const reese: Instrument = (f, length, power, from) => {
  const saws = crowd(f, 3, 32, from);
  const filter = biquad("low", 300, 1.4);
  const bend = slide(f, from);
  let [phase, speed, cutoff] = [0, 0, 300];
  return render(length + 0.05, (t, i) => {
    if (i % STEP === 0) {
      speed = (f * bend(t)) / RATE;
      cutoff = 170 * 2 ** (power * 2.6 + 0.6 * sine(2.9 * t + 0.7));
    }
    phase += speed;
    return gate(t, length, 0.004, 0.05) * (0.4 + 0.6 * power) * (Math.tanh(filter(saws(t, i) * 0.45, cutoff) * 1.6) * 0.55 + sine(phase) * 0.55);
  });
};
/** 手をかざして鳴らすテルミンのような、ゆらゆらとつながる音 */
const theremin: Instrument = (f, length, power, from) => {
  const bend = slide(f, from ?? f * 0.94, from ? 0.055 : 0.03);
  const wave = cycle([0.72, 0.16, 0.05]);
  const air = biquad("band", f * 2, 1.2);
  let [phase, speed, shake] = [0, 0, 1];
  return render(length + 0.3, (t, i) => {
    if (i % STEP === 0) {
      const deep = Math.min(1, Math.max(0, t - 0.2) * 1.6);
      speed = (f * bend(t) * (1 + 0.011 * deep * sine(5.3 * t))) / RATE;
      shake = 1 - 0.14 * deep * (0.5 + 0.5 * sine(5.3 * t + 0.2));
    }
    phase += speed;
    return power * gate(t, length, from ? 0.05 : 0.11, 0.3) * shake * (look(wave, phase) + air(noise()) * 0.05);
  });
};
/** 1 周のうち、上がっている割合が width の、角ばった波の倍音 */
const pulse = (width: number) => Array.from({ length: 24 }, (_, k) => (0.75 / (k + 1)) * Math.sin(Math.PI * (k + 1) * width));

export const electrics = {
  epiano,
  glass,
  sub,
  reese,
  theremin,
  /** 短くはじけるシンセ */
  blip: analog({ spread: 7, low: 220, high: 6500, q: 1.5, half: 0.055, fall: 0.13, release: 0.09 }),
  /** 弦の代わりに弾く、はねる低音 */
  synthbass: analog({ spread: 5, low: 130, high: 3200, q: 2, half: 0.07, hold: 0.1, fall: 0.6, release: 0.04, sub: 0.7, drive: 1.5 }),
  /** 鋭いフィルターで、びよびよと鳴く音 */
  acid: analog({ spread: 1, low: 170, high: 4200, q: 6.5, half: 0.06, hold: 0.06, fall: 0.3, release: 0.03, drive: 2.2 }),
  /** 旋律を弾く、まっすぐなシンセ */
  lead: ensemble({ voices: 3, spread: 9, attack: 0.01, release: 0.12, low: 800, high: 5200, swell: 0.05 }),
  /** たくさんの波を重ねた、まぶしい和音 */
  supersaw: ensemble({ voices: 7, spread: 26, attack: 0.008, release: 0.22, low: 900, high: 8500, swell: 0.02 }),
  /** ゆっくり明るくなって消える、長い和音 */
  glow: ensemble({ voices: 5, spread: 22, attack: 0.55, release: 1, low: 320, high: 2600, swell: 1.1 }),
  /** 丸い笛のようなシンセ */
  soft: reed({ harmonics: [0.68, 0.05, 0.14, 0.02, 0.05, 0.01, 0.02], breath: 0.025, attack: 0.02 }),
  /** 昔のゲーム機の音 */
  chip: reed({ harmonics: pulse(0.25), breath: 0, attack: 0.003 }),
  /** 時報 */
  beep: reed({ harmonics: [0.8, 0.06], breath: 0, attack: 0.003 }),
} satisfies Record<string, Instrument>;

/** 手拍子を何人かで打ったような、少しずつずれた雑音 */
const clap9: Drum = (power) => {
  const [low, high] = [biquad("band", 1250, 1.1), biquad("band", 2600, 0.8)];
  return render(0.4, (t) => {
    const n = noise();
    const near = t < 0.03 ? exp(t % 0.0105, 0.0035) : 0;
    return power * (low(n) + high(n) * 0.45) * (near + (t < 0.024 ? 0 : 0.75 * exp(t - 0.024, 0.04)));
  });
};
/** 響きをいきなり断ち切った、大きなスネア */
const gated: Drum = both((power) => {
  const filter = biquad("band", 1900, 0.4);
  return render(0.34, (t) => power * filter(noise()) * Math.min(1, t / 0.001) * (t < 0.19 ? 0.62 + 0.38 * exp(t, 0.03) : 0.62 * exp(t - 0.19, 0.012)));
}, drum(178, 0.6, 0.06, 2400, 0.3));

export const electricDrums = {
  /** 四つ打ちのキック */
  kick9: drum(49, 3.3, 0.095, 4200, 0.5),
  /** 長くのびるキック */
  kick8: drum(45, 1.9, 0.24, 900, 0.35),
  snap: both(dust("band", 2300, 0.5, 0.001, 0.045), dust("high", 5200, 0.7, 0.001, 0.028), drum(205, 0.7, 0.04, 2500, 0.25)),
  gated,
  clap9,
  open: dust("high", 7200, 0.8, 0.001, 0.07),
  ride: both(dust("high", 6800, 0.6, 0.001, 0.06), tones([[3410, 0.09], [5130, 0.06], [7230, 0.04]], 0.1)),
  rim: tones([[1750, 0.5], [820, 0.35, 0.8], [2610, 0.2, 0.5]], 0.007),
} satisfies Record<string, Drum>;

/** 風のような雑音。from から to [Hz] へ高さを変えながら、上がるときは大きく、下がるときは小さくなる */
export const wind = (seconds: number, from: number, to: number): Wave => {
  const filter = biquad("band", from, 1.3);
  const up = to > from;
  return render(seconds, (t) => {
    const x = t / seconds;
    return filter(noise(), from * (to / from) ** x) * (up ? x ** 2 * Math.min(1, (1 - x) * 30) : (1 - x) ** 2.5 * Math.min(1, x * 60));
  });
};
/** 古いレコードの、ぷちぷちという音 */
export const crackle = (seconds: number): Wave => {
  const [hiss, tone] = [biquad("band", 5200, 0.3), biquad("band", 2600, 0.8)];
  let pop = 0;
  return render(seconds, () => {
    pop = Math.abs(noise()) > 0.99985 ? noise() * 9 : pop * 0.6;
    return hiss(noise()) * 0.035 + tone(pop);
  });
};
