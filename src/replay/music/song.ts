// 楽譜の文字を読んで、楽器を鳴らす
import { midi } from "./harmony.ts";
import { type Arrangement, timeAt } from "./list.ts";
import { Mixer } from "./mixer.ts";
import { electricDrums, electrics } from "./electric.ts";
import { folk, folkDrums } from "./folk.ts";
import { drums, hertz, instruments, random, type Wave } from "./synth.ts";

const PLAYERS = { ...instruments, ...electrics, ...folk };
const BEATERS = { ...drums, ...electricDrums, ...folkDrums };

/** [強さの段階の数, 同じ高さ・長さ・強さの音を作り分ける数]。作った音は順に使い回す */
type Detail = readonly [levels: number, variety: number];
const FINE: Detail = [8, 3];
/** 後ろで長く鳴らす楽器は、違いが分かりにくいので少なくてよい */
const COARSE: Partial<Record<keyof typeof PLAYERS, Detail>> = {
  pad: [3, 1], choir: [4, 1], strings: [6, 2], cello: [6, 2], tremolo: [4, 2], bell: [4, 1], marimba: [6, 1], timpani: [6, 2],
  // 電子楽器は、同じ音が何度も出るのが持ち味なので、作り分けない。フィルターが開いていくものだけ、段階を細かくする
  epiano: [6, 1], glass: [4, 1], blip: [12, 1], acid: [12, 1], synthbass: [10, 1], sub: [4, 1], reese: [5, 1], glow: [3, 1], supersaw: [6, 1], lead: [6, 1], soft: [5, 1], theremin: [5, 1], chip: [4, 1], beep: [2, 1],
  accordion: [5, 2], drone: [3, 1],
};
interface Part {
  /** 始まる小節 */
  from?: number;
  gain?: number;
  pan?: number;
  wet?: number;
  /** 強さの移り変わり。始まりから終わりまでを等しく分け、あいだはなめらかにつなぐ */
  swell?: ReadonlyArray<number>;
  /** pump の拍で沈む深さ (0〜1) */
  duck?: number;
  /** やまびこ。何拍おきに、どれだけの大きさで、何回返すか。左右から交互に返る */
  echo?: readonly [beats: number, keep: number, times: number];
}
const shapeOf = (swell: ReadonlyArray<number> | undefined) => (x: number) => {
  if (!swell || swell.length < 2) return swell?.[0] ?? 1;
  const p = Math.min(0.9999, Math.max(0, x)) * (swell.length - 1);
  const i = Math.floor(p);
  return swell[i]! + (swell[i + 1]! - swell[i]!) * (p - i);
};

export const repeat = <T>(list: ReadonlyArray<T>, times: number): ReadonlyArray<T> => Array.from({ length: times }, () => list).flat();
/** 休みの小節 */
export const rest = (bars: number) => repeat(["-"], bars);

/** ^ で付ける飾りの音の長さ [秒] と、もとの音からの高さ [半音]。4 度上なら、どの音に付けても調から外れにくい */
const GRACE = 0.042;
const CUT = 5;

/** 曲を書くための台。長さの単位は拍で、何拍子の曲でも、1 小節を 4 とする */
export class Song {
  readonly #beat: number;
  readonly #swing: number;
  readonly #pair: number;
  readonly #loose: number;
  readonly #form: Pick<Arrangement, "seconds" | "bars" | "rush">;
  readonly #pulses: number;
  readonly #lilt: number;
  readonly #made = new Map<string, Wave>();
  readonly #used = new Map<string, number>();
  readonly mixer: Mixer;
  /**
   * swing は、grid (拍) おきの裏をどれだけ遅らせるか。loose は、人が弾いたような時刻のばらつき。
   * pulses は 1 小節の中の大きな拍の数 (8 分の 6 拍子なら 2)、lilt は 3 つに分けた拍のはじめをどれだけ長くするか
   */
  constructor({ seconds, bars, rush = 1, swing = 0, grid = 0.5, loose = 1, pulses = 4, lilt = 0 }: Pick<Arrangement, "seconds" | "bars" | "rush"> & { swing?: number; grid?: number; loose?: number; pulses?: number; lilt?: number }) {
    this.#form = { seconds, bars, rush };
    this.#pulses = pulses;
    this.#lilt = lilt;
    this.#beat = seconds / bars / 4;
    this.#swing = swing;
    this.#pair = grid * 2;
    this.#loose = loose;
    this.mixer = new Mixer(seconds, true);
  }
  /** 拍 → 秒 */
  time(beat: number) {
    const n = beat / this.#pair;
    const f = n - Math.floor(n);
    const s = this.#swing;
    const even = (Math.floor(n) + (f < 0.5 ? f * (1 + s) : 0.5 * (1 + s) + (f - 0.5) * (1 - s))) * this.#pair;
    if (!this.#lilt && this.#form.rush === 1) return even * this.#beat;
    const p = (even / 4) * this.#pulses;
    const g = p - Math.floor(p);
    const late = this.#lilt * (g < 1 / 3 ? g * 3 : 1 - (g - 1 / 3) * 1.5);
    return timeAt(this.#form, (p + late) / this.#pulses);
  }
  /** 強さを段階に分けて音を作り、残りは音量で合わせる */
  #add(key: string, [levels, variety]: Detail, power: number, make: (level: number) => Wave, at: number, gain: number, pan: number, wet: number, { duck, echo }: Part) {
    const level = Math.max(1, Math.round(power * levels)) / levels;
    const turn = this.#used.get(key) ?? 0;
    this.#used.set(key, turn + 1);
    const name = `${key} ${level} ${turn % variety}`;
    const wave = this.#made.get(name) ?? make(level);
    this.#made.set(name, wave);
    const size = (gain * power) / level;
    this.mixer.add(wave, at, size, pan, wet, duck);
    if (!echo) return;
    const [beats, keep, times] = echo;
    for (let n = 1; n <= times; n++) this.mixer.add(wave, at + n * beats * this.#beat, size * keep ** n, (n % 2 ? -1 : 1) * Math.max(0.45, Math.abs(pan)) * (pan < 0 ? -1 : 1), wet, duck);
  }
  /**
   * 音を並べる。小節を等しく分け、_ は前の音を伸ばし、- は休み、+ は重ね、! は強く、, は弱く、~ は前の音からなめらかにつなぐ。^ は、短い飾りの音を前に付ける。
   * bars は小節ごとの文字、shift は高さのずれ [半音]、wide は重ねた音の左右の広がり、both は同じものを 2 組で弾いて左右に離す幅、
   * strum は、重ねた音をかき鳴らすときの弦と弦の間 [秒] (拍の頭は低いほうから、裏は高いほうから)
   */
  play(instrument: keyof typeof PLAYERS, bars: ReadonlyArray<string>, { from = 0, gain = 0.3, pan = 0, wet = 0.2, power = 0.7, legato = 0.95, shift = 0, wide = 0, both = 0, strum = 0, swell, duck, echo }: Part & { power?: number; legato?: number; shift?: number; wide?: number; both?: number; strum?: number }) {
    const make = PLAYERS[instrument];
    const shape = shapeOf(swell);
    const tokens = bars.flatMap((text, n) => {
      const list = text.split(/\s+/).filter(Boolean);
      if (![1, 2, 3, 4, 6, 8, 9, 12, 16, 18].includes(list.length)) throw new Error(`${instrument} の ${from + n + 1} 小節目の長さが違います: ${text}`);
      return list.map((token, i) => ({ token, beat: (n + i / list.length) * 4 }));
    });
    let before: number | undefined;
    tokens.forEach(({ token, beat }, i) => {
      if (token === "_") return;
      if (token === "-") {
        before = undefined;
        return;
      }
      let last = i + 1;
      while (tokens[last]?.token === "_") last++;
      const end = tokens[last]?.beat ?? bars.length * 4;
      const slurred = tokens[last]?.token.startsWith("~");
      const at = this.time(from * 4 + beat);
      const exact = (this.time(from * 4 + end) - at) * (slurred ? 1 : legato);
      // だんだん速くなる曲では、1 音ごとに長さが違う。作った音を使い回せるように、0.02 秒きざみにそろえる
      const length = this.#form.rush === 1 ? exact : Math.max(1, Math.round(exact * 50)) / 50;
      // 拍の頭は少し強く、裏は少し弱く
      const pulse = (beat / 4) * this.#pulses;
      const onPulse = Math.abs(pulse - Math.round(pulse)) < 1e-6;
      const accent = (token.endsWith("!") ? 1.3 : token.endsWith(",") ? 0.6 : 1) * (beat % 4 === 0 ? 1.05 : onPulse ? 1 : 0.94);
      const grace = /^~?\^/.test(token) ? Math.min(GRACE, length / 3) : 0;
      const notes = token.replace(/^~?\^?/, "").replace(/[!,]$/, "").split("+").map((name) => midi(name) + shift);
      const slide = token.startsWith("~") && notes.length === 1 ? before : undefined;
      before = notes[0];
      notes.forEach((note, k) => {
        const place = pan + (notes.length > 1 ? (k / (notes.length - 1) - 0.5) * wide : 0);
        for (const side of both ? [-both, both] : [0]) {
          const strong = Math.min(1, power * accent * shape(beat / (bars.length * 4)) * (0.94 + random() * 0.12));
          const start = at + (random() - 0.5) * 0.008 * this.#loose + (onPulse ? k : notes.length - 1 - k) * strum;
          const sound = (pitch: number, long: number, from: number | undefined, late: number, loud: number) =>
            this.#add(`${instrument} ${pitch} ${from} ${long.toFixed(3)}`, COARSE[instrument] ?? FINE, loud, (level) => make(hertz(pitch), long, level, from === undefined ? undefined : hertz(from)), start + late, both ? gain * 0.7 : gain, Math.max(-1, Math.min(1, place + side)), wet, { duck, echo });
          if (grace) sound(note + CUT, grace, slide, 0, strong * 0.8);
          sound(note, length - grace, grace ? undefined : slide, grace, strong);
        }
      });
    });
  }
  /** 打楽器。x 強, o 中, . 弱, - 休み */
  beatOn(name: keyof typeof BEATERS, bars: ReadonlyArray<string>, { from = 0, gain = 0.3, pan = 0, wet = 0.15, swell, duck, echo }: Part) {
    const shape = shapeOf(swell);
    bars.forEach((text, n) => {
      const hits = text.replace(/\s+/g, "");
      [...hits].forEach((c, i) => {
        const power = { x: 1, o: 0.65, ".": 0.35 }[c];
        if (power === undefined) return;
        const beat = (n + i / hits.length) * 4;
        this.#add(name, FINE, Math.min(1, power * shape(beat / (bars.length * 4)) * (0.93 + random() * 0.14)), BEATERS[name], this.time(from * 4 + beat) + (random() - 0.5) * 0.005 * this.#loose, gain, pan, wet, { duck, echo });
      });
    });
  }
  /** duck を付けた楽器を、x の拍で沈ませ、back 拍かけて戻す。その楽器を鳴らす前に呼ぶ。キックが前に出て、曲が脈を打つ */
  pump(bars: ReadonlyArray<string>, { from = 0, back = 0.8 }: { from?: number; back?: number } = {}) {
    bars.forEach((text, n) => {
      const hits = text.replace(/\s+/g, "");
      [...hits].forEach((c, i) => {
        if (c === "x") this.mixer.dip(this.time((from + n + i / hits.length) * 4), back * this.#beat);
      });
    });
  }
}
