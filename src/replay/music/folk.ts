// ケルト音楽の楽器。ケルトの版 (celtic.ts) で使う
import { biquad, both, crowd, cycle, decay, type Drum, drum, dust, ensemble, exp, gate, type Instrument, look, noise, pluck, RATE, reed, render, sine, slide, STEP, tones } from "./synth.ts";

/** 縦笛。harmonics は倍音の強さ、breath は混ざる息、chiff は吹き始めの息、depth はビブラートの深さ */
const blown = ({ harmonics, breath, chiff, attack, release, depth }: { harmonics: ReadonlyArray<number> } & Record<"breath" | "chiff" | "attack" | "release" | "depth", number>): Instrument => {
  const table = cycle(harmonics);
  return (f, length, power, from) => {
    const [air, hiss, puff] = [biquad("band", f * 2, 1.2), biquad("band", 5200, 0.7), decay(0.014)];
    const bend = slide(f, from);
    let [phase, speed, shake] = [0, 0, 1];
    return render(length + release, (t, i) => {
      if (i % STEP === 0) {
        const deep = Math.min(1, Math.max(0, t - 0.28) * 2.5);
        speed = (f * (1 + depth * deep * sine(5.1 * t) - (from ? 0 : 0.012 * exp(t, 0.01))) * bend(t)) / RATE;
        shake = 1 - depth * 9 * deep * (0.5 + 0.5 * sine(5.1 * t + 0.25));
      }
      phase += speed;
      const wind = noise();
      return power * gate(t, length, from ? attack * 0.6 : attack, release) * shake * (look(table, phase) + air(wind) * breath + hiss(wind) * (breath * 0.15 + (from ? 0.05 : chiff) * puff()));
    });
  };
};
/** 1 人で弾くフィドル。弓が弦をこする音と、胴の響きを付ける */
const fiddle: Instrument = (f, length, power, from) => {
  const saws = crowd(f, 2, 5, from);
  const tone = biquad("low", 1700 + 4300 * power, 0.7);
  const thin = biquad("high", f * 0.8, 0.7);
  const [air, wood, nose, bridge] = [biquad("band", 285, 2.5), biquad("band", 470, 2.5), biquad("band", 1150, 1.4), biquad("band", 2700, 1.2)];
  const scratch = decay(0.012);
  const attack = from ? 0.01 : 0.018;
  return render(length + 0.08, (t, i) => {
    const bow = gate(t, length, attack, 0.08) * (0.82 + 0.18 * Math.min(1, t / 0.12)) * power;
    const v = thin(tone(saws(t, i) * 0.26 * bow + noise() * (0.012 + (from ? 0.05 : 0.16) * scratch()) * bow));
    return v * 0.45 + air(v) * 0.5 + wood(v) * 0.75 + nose(v) * 0.55 + bridge(v) * 0.6;
  });
};
/** バグパイプの、同じ高さで鳴り続ける管 */
const drone: Instrument = (f, length, power) => {
  const saws = crowd(f, 3, 6);
  const [low, nose] = [biquad("low", 700 + 1100 * power, 0.8), biquad("band", 780, 1.4)];
  return render(length + 0.35, (t, i) => {
    const v = low(saws(t, i) * 0.2 * power * gate(t, length, 0.3, 0.35));
    return v + nose(v) * 0.8;
  });
};
/** 同じ高さの弦を 2 本ずつ張った、ブズーキ */
const string = pluck({ sustain: 1.5, bright: 7200, pick: 0.12, body: 0.7, mute: 0.12 });
const bouzouki: Instrument = (f, length, power) => {
  const [a, b] = [string(f * 0.9988, length, power * 0.62), string(f * 1.0012, length, power * 0.62)];
  for (let i = 0; i < a.length; i++) a[i]! += b[i] ?? 0;
  return a;
};

export const folk = {
  /** ティン・ホイッスル */
  whistle: blown({ harmonics: [0.72, 0.17, 0.05, 0.015], breath: 0.06, chiff: 0.4, attack: 0.009, release: 0.04, depth: 0.004 }),
  /** 低くて息の多い、ロー・ホイッスル */
  lowwhistle: blown({ harmonics: [0.68, 0.2, 0.09, 0.02], breath: 0.2, chiff: 0.35, attack: 0.03, release: 0.12, depth: 0.009 }),
  fiddle,
  /** イリアン・パイプス。強弱がつかず、鼻にかかった音 */
  pipes: reed({ harmonics: [0.26, 0.36, 0.42, 0.36, 0.27, 0.24, 0.17, 0.15, 0.1, 0.08, 0.06, 0.05, 0.03], breath: 0.012, attack: 0.01 }),
  drone,
  harp: pluck({ sustain: 3.2, bright: 3600, pick: 0.4, body: 0.35, mute: 0.5 }),
  guitar: pluck({ sustain: 2.2, bright: 5200, pick: 0.17, body: 0.9, mute: 0.16 }),
  bouzouki,
  accordion: ensemble({ voices: 3, spread: 8, attack: 0.018, release: 0.06, low: 1500, high: 4200, swell: 0.03, body: 0.5 }),
} satisfies Record<string, Instrument>;

export const folkDrums = {
  /** バウロン。片手で持つ、ひと張りの太鼓 */
  bodhran: drum(84, 0.4, 0.11, 640, 1.2),
  /** バウロンのふちに近いところ */
  edge: both(drum(196, 0.3, 0.032, 2400, 0.8), tones([[512, 0.16]], 0.014)),
  /** 板の床を踏む足 */
  stomp: both(drum(70, 0.6, 0.035, 520, 1.5), tones([[238, 0.24], [405, 0.12]], 0.012)),
  /** 指にはさんで打ち合わせる骨 */
  bones: both(tones([[2080, 0.4], [3310, 0.28], [5190, 0.12]], 0.007), dust("high", 5000, 0.7, 0.0005, 0.005)),
  tambourine: both(dust("high", 7000, 0.7, 0.001, 0.03), tones([[6200, 0.08], [7900, 0.07], [9400, 0.05]], 0.04)),
} satisfies Record<string, Drum>;
