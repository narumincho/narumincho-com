// リプレイの BGM と効果音の楽譜。
// ゲームの始まりから終わりまで、レを中心にした同じ音の並びでまとめ、場面が変わっても 1 つの作品に聞こえるようにする
import type { Tune } from "../data.ts";
import { normalize } from "./loudness.ts";
import { drums, hertz, horn, instruments, midi, Mixer, reseed, type Sides, Song } from "./synth.ts";

export type Effect = "horn-start" | "horn-end" | "find";

const repeat = (list: string[], times: number) => Array.from({ length: times }, () => list).flat();
/** 和音の構成音 (根音・3 度・5 度) */
const CHORDS: Record<string, string[]> = {
  Dm: ["D", "F", "A"], Bb: ["Bb", "D", "F"], C: ["C", "E", "G"], Gm: ["G", "Bb", "D"], A: ["A", "C#", "E"], Am: ["A", "C", "E"], F: ["F", "A", "C"],
  G: ["G", "B", "D"], Em: ["E", "G", "B"], D: ["D", "F#", "A"], Bm: ["B", "D", "F#"], E7: ["E", "G#", "D"],
};
/** 和音を、低いほうの音 low から上に積む */
const stack = (name: string, low: string, count = 3) => {
  const out: string[] = [];
  const floor = midi(low);
  for (let note = floor; out.length < count; note++) {
    const hit = CHORDS[name]!.find((n) => midi(`${n}4`) % 12 === note % 12);
    if (hit) out.push(`${hit}${Math.floor(note / 12) - 1}`);
  }
  return out;
};
const chord = (name: string, low: string, count?: number) => stack(name, low, count).join("+");

/** 始まる前。のんびりした箏とマリンバ */
const wait = () => {
  const s = new Song({ tempo: 96, bars: 16 });
  const chords = "G Em C D G Em Am D C D Bm Em C G Am D".split(" ");
  s.play("koto", [
    "D5 - B4 - G4 A4 B4 _", "E5 _ D5 B4 A4 _ G4 -", "E4 G4 A4 _ G4 A4 C5 _", "A4 _ _ - D4 E4 F#4 A4",
    "D5 - B4 - G4 A4 B4 _", "E5 _ G5 E5 D5 _ B4 -", "C5 B4 A4 _ E4 A4 C5 _", "D5 _ _ _ - - - -",
    "E5 _ _ D5 C5 _ G4 _", "F#5 _ _ E5 D5 _ A4 _", "D5 _ F#5 _ B4 _ D5 _", "E5 _ _ _ G4 A4 B4 _",
    "C5 _ E5 _ D5 C5 A4 G4", "B4 _ D5 _ G4 _ _ -", "A4 _ C5 B4 A4 _ E4 _", "F#4 _ A4 _ D4 _ - -",
  ], { gain: 0.4, pan: -0.15, wet: 0.35, legato: 1.4 });
  s.play("marimba", chords.map((c) => { const [a, b, d] = stack(c, "G3"); return `- ${b}, - ${d}, - ${b}, ${a}, ${d},`; }), { gain: 0.3, pan: 0.35, wet: 0.25 });
  s.play("pad", chords.map((c) => `${chord(c, "D4")} _ _ _`), { unit: 1, gain: 0.11, wide: 1.2, wet: 0.4, legato: 1.05 });
  s.play("bass", chords.map((c) => { const [r, , f] = stack(c, "E2"); return `${r} _ _ - ${f}, _ ${r}, -`; }), { gain: 0.5, wet: 0.08 });
  s.play("flute", ["- - - - - - - -", ...repeat(["- - - - - - - -"], 6), "- - A5 _ F#5 _ E5 D5", "G5 _ _ _ _ _ E5 _", "A5 _ _ _ _ _ F#5 _", "F#5 _ _ _ _ _ D5 _", "G5 _ _ _ _ _ _ -"], { gain: 0.08, pan: 0.25, wet: 0.5, power: 0.6 });
  s.beatOn("shaker", repeat([". - o - . - o ."], 16), { gain: 0.12, pan: 0.3 });
  s.beatOn("block", repeat(["- - - - o - - -", "- - - - o - - ."], 8), { gain: 0.12, pan: -0.4, wet: 0.3 });
  s.beatOn("taiko", repeat(["o - - - - - . -"], 16), { gain: 0.16, wet: 0.2 });
  return s.mixer.finish();
};

/** 隠れているとき。忍び足の低音と、はじいた弦 */
const hide = () => {
  const s = new Song({ tempo: 104, bars: 24, swing: 0.24 });
  const walk = ["D2 - A2, -", "D2 - F2 E2,", "D2 - A2, -", "Bb2 - A2 -", "G2 - D2, -", "G2 - Bb2 -", "A2 - E2, -", "A2 C#3 E3, -"];
  const tune = [
    "D4! - F4 - A4 - G#4, A4", "- - F4, - D4 - - -", "D4! - F4 - A4 - Bb4, A4", "- - G4, F4 E4 - - -",
    "G4! - Bb4 - D5 - C#5, D5", "- - Bb4, - G4 - - -", "A4! - G4 - E4 - C#4 -", "E4, - - - A3 - - -",
  ];
  const middle = "Gm Dm A Dm Gm Dm E7 A".split(" ");
  s.play("bass", [...walk, "G2 - D3, -", "D2 - A2, -", "A2 - E2, -", "D2 - F2, -", "G2 - D3, -", "D2 - A2, -", "E2 - B2, -", "A2 - C#3, -", ...walk], { unit: 1, gain: 0.55, wet: 0.1, legato: 0.5 });
  s.play("pizz", tune, { gain: 0.5, pan: -0.2, wet: 0.3 });
  s.play("pizz", tune, { from: 16, gain: 0.42, pan: -0.25, wet: 0.3 });
  s.play("marimba", tune, { from: 16, gain: 0.16, pan: 0.3, wet: 0.3, shift: 12 });
  s.play("pizz", middle.map((c) => { const v = chord(c, "C4"); return `- ${v}, - ${v}, - ${v}, - ${v},`; }), { from: 8, gain: 0.34, pan: 0.3, wide: 0.3, wet: 0.3 });
  s.play("bassoon", [
    "G2 _ Bb2 _ D3 _ Bb2 _", "A2 _ F2 _ D2 _ - -", "C#3 _ E3 _ G3 _ E3 _", "F3 _ E3 _ D3 _ - -",
    "Bb2 _ D3 _ G3 _ F3 E3", "F3 _ D3 _ A2 _ - -", "B2 _ D3 _ G#3 _ E3 D3", "E3 _ C#3 _ A2 _ - -",
  ], { from: 8, gain: 0.16, pan: 0.1, wet: 0.25, legato: 0.72 });
  s.play("clarinet", [
    "F4 _ _ _ E4 _ _ _", "D4 _ _ _ _ _ - -", "F4 _ _ _ E4 _ _ _", "D4 _ _ _ C#4 _ - -",
    "Bb3 _ _ _ A3 _ _ _", "G3 _ _ _ D4 _ _ _", "C#4 _ _ _ E4 _ _ _", "A3 _ _ _ _ _ - -",
  ], { from: 16, gain: 0.12, pan: 0.15, wet: 0.4 });
  s.beatOn("block", repeat(["o - - . - - o -", "- - . - o - - -"], 12), { gain: 0.16, pan: 0.45, wet: 0.35 });
  s.beatOn("brush", repeat(["- - o - - - o -"], 24), { gain: 0.09, pan: -0.3 });
  s.beatOn("hat", repeat([". - . . . - . ."], 24), { gain: 0.05, pan: 0.25 });
  return s.mixer.finish({ room: 0.8, drive: 1.5 });
};

/** 探しているとき。低くのびる音の上に、箏と尺八 */
const seek = () => {
  const s = new Song({ tempo: 80, bars: 16 });
  const [a, b, c, d] = ["D3 A3 D4 Eb4 D4 A3 G3, A3", "D3 A3 Bb3 A3 G3 Eb3 D3 -", "G3 Bb3 D4 Eb4 G4 Eb4 D4 Bb3", "A3 Bb3 A3 G3 Eb3 D3 - -"];
  s.play("koto", [a, b, a, d, a, b, a, d, c, "G3 Bb3 D4 G4 D4 Bb3 G3 -", a, d, "G3 Bb3 D4 Bb3 A3 Bb3 D4 _", b, a, "D3 _ _ _ - - - -"], { gain: 0.32, pan: -0.25, wet: 0.45, legato: 1.8 });
  s.play("shakuhachi", ["A4 _ _ Bb4", "A4 _ G4 _", "Eb4 _ _ D4", "D4 _ _ -", "D5 _ _ Eb5", "D5 _ Bb4 _", "A4 _ _ G4", "A4 _ _ _", "G4 _ A4 Bb4", "A4 _ G4 Eb4", "D4 _ _ _", "- - - -"], { from: 4, unit: 1, gain: 0.2, pan: 0.2, wet: 0.6, power: 0.65 });
  const drone = [...repeat(["D2+A2 _ _ _"], 8), "G2+D3 _ _ _", "G2+D3 _ _ _", ...repeat(["D2+A2 _ _ _"], 2), "G2+D3 _ _ _", ...repeat(["D2+A2 _ _ _"], 3)];
  s.play("pad", drone, { unit: 1, gain: 0.24, wide: 0.6, wet: 0.35, legato: 1.1 });
  s.play("strings", repeat(["- - - -", "- - - -", "- - - -", "- - Eb5+A5, _"], 4), { unit: 1, gain: 0.03, wide: 1.4, wet: 0.7 });
  s.beatOn("heart", repeat(["o . - - - - - -"], 16), { gain: 0.5, wet: 0.05 });
  s.beatOn("taiko", repeat(["- - - - - - - -", "- - - - - - . o"], 8), { gain: 0.34, wet: 0.5 });
  s.beatOn("hyoshigi", [...repeat(["- - - - - - - -"], 3), "- - - - o - - -", ...repeat(["- - - - - - - -"], 3), "- - - - o - . -", ...repeat(["- - - - - - - -"], 3), "- - - - o - - -", ...repeat(["- - - - - - - -"], 3), "o - - - o - - - o - o - oooo"], { gain: 0.1, pan: 0.4, wet: 0.8 });
  return s.mixer.finish({ room: 0.9, damp: 0.3 });
};

/** 追いかけ。太鼓と速い弦 */
const chase = () => {
  const s = new Song({ tempo: 152, bars: 32 });
  const chords = "Dm Dm Bb C Dm Dm Gm A Dm Dm Bb C Dm Dm Gm A Bb C Am Dm Gm C F A".split(" ");
  s.play("spiccato", chords.map((c) => {
    const [r, t, f, o] = stack(c, "A3", 4);
    return `${r}! ${r}, ${t} ${r}, ${f}! ${r}, ${t} ${r}, ${o}! ${r}, ${f} ${r}, ${t}! ${r}, ${f} ${r},`;
  }), { unit: 0.25, gain: 0.36, pan: -0.35, wet: 0.2 });
  const low = [...chords, ..."Dm Dm Dm Dm Gm Gm A A".split(" ")].map((c) => stack(c, "D2", 4));
  s.play("bass", low.map(([r, , f, o]) => `${r}! ${r}, ${r} ${o} ${r}, ${r} ${f} ${r},`), { gain: 0.5, wet: 0.06, legato: 0.8 });
  s.play("spiccato", low.map(([r, , f, o]) => `${r}! ${r}, ${r} ${o} ${r}, ${r} ${f} ${r},`), { gain: 0.3, pan: 0.2, wet: 0.1 });
  const first = ["A4 _ D5! _ _ _ E5 F5", "E5 _ D5 _ A4 _ _ _", "Bb4 _ D5! _ _ _ F5 _", "E5 _ _ D5 C5 _ G4 _", "A4 _ D5! _ _ _ E5 F5"];
  const lead = [...first, "G5! _ F5 _ D5 _ _ _", "Bb5! _ A5 _ G5 _ D5 _", "A5! _ _ _ E5 _ C#5 _", ...first, "F5 _ G5 _ A5! _ F5 _", "G5 _ Bb5! _ A5 _ G5 _", "A5! _ _ _ _ _ - -"];
  s.play("brass", lead, { gain: 0.34, pan: 0.12, wet: 0.3, legato: 0.85 });
  s.play("shamisen", lead.slice(8), { from: 8, gain: 0.32, pan: -0.15, wet: 0.2 });
  const long = ["D5 _ _ _ F5 _ _ _", "E5 _ _ _ G5 _ _ _", "E5 _ _ _ C5 _ _ _", "D5 _ _ _ _ _ A4 _", "Bb4 _ _ _ D5 _ _ _", "C5 _ _ _ E5 _ _ _", "F5 _ _ _ C5 _ A4 _", "C#5 _ _ _ E5 _ _ _"];
  s.play("strings", long, { from: 16, gain: 0.34, pan: -0.1, wet: 0.4, legato: 1.02 });
  s.play("strings", long, { from: 16, gain: 0.18, pan: 0.3, wet: 0.4, legato: 1.02, shift: 12 });
  s.play("shamisen", [
    "D4! D4 Eb4 D4 G4! - A4 -", "Bb4! A4 G4 Eb4 D4 - - -", "D4! D4 Eb4 D4 G4! - A4 -", "D5! Bb4 A4 G4 A4 - - -",
    "G4! G4 A4 G4 Bb4! - D5 -", "Eb5! D5 Bb4 A4 G4 - - -", "A4! A4 Bb4 A4 C#5! - E5 -", "A5! G5 E5 C#5 A4! - A4 A4",
  ], { from: 24, gain: 0.44, pan: -0.1, wet: 0.25 });
  s.play("brass", ["- - - - - - - -", "- - - - D4+A4! _ - -", "- - - - - - - -", "- - - - A3+E4! _ - -", "- - - - - - - -", "- - - - G3+D4! _ - -", "A3+E4 _ _ _ _ _ _ _", "C#4+E4 _ _ _ A3+E4! - - -"], { from: 24, gain: 0.16, wide: 0.5, wet: 0.35 });
  s.beatOn("kick", repeat(["x - - o - - x -", "x - - o - x o -"], 12), { gain: 0.36, wet: 0.04 });
  s.beatOn("snare", repeat(["- - x - - - x -"], 24), { gain: 0.24, pan: 0.05, wet: 0.18 });
  s.beatOn("hat", repeat(["o . x . o . x ."], 24), { gain: 0.1, pan: 0.3 });
  s.beatOn("shime", repeat([". . x . . x . . x . . x . . x ."], 24), { gain: 0.1, pan: -0.4, wet: 0.2 });
  s.beatOn("taiko", [...repeat(["x - - - - - - -", "- - - - - - o o", "x - - - - - - -", "- - - - x - x x"], 6), ...repeat(["x - o o x - o -", "x - o o x o x o"], 3), "x o x o x o x o", "x x x x x x x x"], { gain: 0.36, wet: 0.3 });
  s.beatOn("tom", ["", "", "", "", "", "", "", ""].map((_, i) => (i === 7 ? "oooo oooo xxxx xxxx" : i % 2 ? "- - o o - o x -" : "- o - o - - o -")), { from: 24, gain: 0.3, pan: 0.25, wet: 0.25 });
  s.beatOn("cymbal", ["x", ...repeat(["-"], 7), "o", ...repeat(["-"], 7), "x", ...repeat(["-"], 7), "o"], { gain: 0.13, pan: -0.25, wet: 0.3 });
  return s.mixer.finish({ room: 0.76, drive: 1.1 });
};

/** 残り 1 分。時計の音に合わせて、少しずつ高く、にぎやかになる。ちょうど 60 秒 */
const last = () => {
  const s = new Song({ tempo: 128, bars: 32 });
  const chords = "Dm Bb Gm A Dm Bb Gm A".split(" ");
  const pulse = (list: string[]) => list.map((c) => { const [r, , f, o] = stack(c, "D2", 4); return `${r}! ${r}, ${r} ${r}, ${o} ${r}, ${f} ${r},`; });
  s.beatOn("tick", repeat(["x - . - o - . -"], 32), { gain: 0.16, pan: 0.2, wet: 0.35 });
  s.beatOn("tock", repeat(["- - x - - - x -"], 32), { gain: 0.13, pan: -0.2, wet: 0.35 });
  s.play("spiccato", repeat(["D3! D3, Eb3 D3, D3! D3, F3 Eb3,"], 8), { gain: 0.34, pan: -0.15, wet: 0.2 });
  s.play("bass", repeat(["D2 - - - D2, - - -"], 8), { gain: 0.6, wet: 0.1 });
  s.beatOn("heart", repeat(["o . - - o . - -"], 8), { gain: 0.45, wet: 0.05 });
  s.play("koto", ["- - - -", "- - - -", "- - - -", "D5 Eb5 D5 -", "- - - -", "- - - -", "- - - -", "A4 Bb4 A4 -"], { unit: 1, gain: 0.22, pan: 0.3, wet: 0.6, legato: 1.5 });
  const melody = ["A4 _ _ Bb4", "A4 _ F4 _", "G4 _ _ A4", "E4 _ _ _", "A4 _ _ Bb4", "D5 _ C5 _", "Bb4 _ A4 G4", "A4 _ _ _"];
  [[8, 0], [16, 2], [24, 4]].forEach(([from, shift], n) => {
    s.play("bass", pulse(chords), { from, shift, gain: 0.6, wet: 0.08, legato: 0.8 });
    s.play("spiccato", pulse(chords), { from, shift: shift + 12, gain: 0.28, pan: 0.15, wet: 0.15 });
    s.play("strings", melody, { from, shift, unit: 1, gain: 0.3 + n * 0.03, pan: -0.15, wet: 0.4, legato: 1.02 });
    if (n > 0) s.play("strings", melody, { from, shift: shift + 12, unit: 1, gain: 0.16, pan: 0.25, wet: 0.4, legato: 1.02 });
    if (n > 0) s.play("brass", chords.map((c) => `${chord(c, "F3")}! _ - ${chord(c, "F3")}, - - ${chord(c, "F3")} -`), { from, shift, gain: 0.14, wide: 0.7, wet: 0.3 });
    if (n > 1) {
      s.play("spiccato", chords.map((c) => { const [r, t, f] = stack(c, "A3"); return `${f}! ${r}, ${t} ${r}, ${f}! ${r}, ${t} ${r}, ${f}! ${r}, ${t} ${r}, ${f}! ${r}, ${t} ${r},`; }), { from, shift, unit: 0.25, gain: 0.2, pan: -0.4, wet: 0.2 });
    }
  });
  s.beatOn("taiko", [...repeat(["- - - - - - - -"], 7), "- - - - o - x -", ...repeat(["x - - - - - o -", "o - - - - - o o"], 4), ...repeat(["x - - o x - - o"], 8), ...repeat(["x - o o x - o o"], 7), "x-x-x-x-x-x-xxxx"], { gain: 0.34, wet: 0.3 });
  s.beatOn("snare", [...repeat(["- - o - - - o -"], 8), ...repeat(["- - x - - - x ."], 7), "o-o-o-o-oooooxxx"], { from: 16, gain: 0.24, wet: 0.2 });
  s.beatOn("hat", repeat(["o . o . o . o ."], 16), { from: 16, gain: 0.08, pan: 0.3 });
  s.beatOn("cymbal", ["-", ...repeat(["-"], 7), "o", ...repeat(["-"], 7), "x", ...repeat(["-"], 7), "x"], { gain: 0.12, pan: -0.2, wet: 0.3 });
  for (const bar of [8, 16, 24]) s.mixer.add(drums.swell(1), s.time(bar * 4) - 1.75, 0.07, 0.2, 0.3);
  return s.mixer.finish({ room: 0.8, drive: 1.05 });
};

/** 終わったあと。お祭りのように、ほっとして明るく */
const after = () => {
  const s = new Song({ tempo: 108, bars: 24, swing: 0.12 });
  const part = "C G Am D G Em Am G".split(" ");
  const chords = ["G", "C", "D", "G", "Em", "C", "D", "G", ...part, ...part];
  const tune = [
    "G4 _ A4 _ B4 _ D5 _", "E5! _ _ D5 E5 _ G5 _", "D5 _ _ B4 A4 _ F#4 _", "G4 _ _ _ _ _ D4 _",
    "E4 _ G4 _ B4 _ _ _", "C5 _ B4 _ A4 _ G4 _", "A4 _ B4 _ A4 _ D5 _", "B4 _ _ _ _ _ - -",
  ];
  const second = [
    "E5! _ _ E5 D5 _ C5 _", "D5! _ _ D5 B4 _ G4 _", "C5! _ _ C5 B4 _ A4 _", "A4 _ _ _ D4 E4 F#4 A4",
    "B4! _ _ D5 G5 _ _ _", "E5 _ _ D5 B4 _ _ _", "C5 _ E5 _ C5 _ A4 _", "G4 _ _ _ _ _ - -",
  ];
  s.play("koto", [...tune, ...second, ...second], { gain: 0.42, pan: -0.2, wet: 0.3, legato: 1.3 });
  s.play("flute", second, { from: 8, gain: 0.13, pan: 0.2, wet: 0.4, shift: 12 });
  s.play("flute", second, { from: 16, gain: 0.15, pan: 0.2, wet: 0.4, shift: 12 });
  s.play("clarinet", part.map((c) => { const [a, b, d] = stack(c, "D4"); return `${d} _ _ _ ${b} _ ${a} _`; }), { from: 16, gain: 0.1, pan: -0.05, wet: 0.35 });
  s.play("marimba", chords.map((c) => { const [a, b, d] = stack(c, "G3"); return `${a}, - ${b} ${d}, - ${b} ${d} -`; }), { gain: 0.28, pan: 0.4, wet: 0.2 });
  s.play("bass", chords.map((c) => { const [r, , f] = stack(c, "E2"); return `${r}! _ - ${r}, ${f} _ ${r}, -`; }), { gain: 0.55, wet: 0.08 });
  s.play("pad", chords.map((c) => `${chord(c, "D4")} _ _ _`), { unit: 1, gain: 0.11, wide: 1.2, wet: 0.4, legato: 1.05 });
  s.beatOn("taiko", repeat(["x - - o - o - -", "x - - o - o o -"], 12), { gain: 0.3, wet: 0.2 });
  s.beatOn("shime", [...repeat(["- - - - - - - -"], 8), ...repeat(["- . o . - . o o"], 16)], { gain: 0.12, pan: -0.35, wet: 0.2 });
  s.beatOn("clap", [...repeat(["- - - - - - - -"], 8), ...repeat(["- - o - - - o -"], 16)], { gain: 0.36, pan: 0.1, wet: 0.3 });
  s.beatOn("kane", repeat(["o - . . o - . -"], 24), { gain: 0.035, pan: 0.45, wet: 0.3 });
  s.beatOn("shaker", repeat([". - o - . - o ."], 24), { gain: 0.1, pan: 0.3 });
  return s.mixer.finish();
};

const pitch = (name: string) => hertz(midi(name));
/** 始まりの角笛。低いところから 5 度上がる */
const hornStart = () => {
  const m = new Mixer(5.4, false);
  m.add(horn(5, [[0.02, 2.9, pitch("D3"), pitch("A3")]]), 0, 0.5, 0, 0.7);
  return m.finish({ room: 0.92, damp: 0.25 });
};
/** 終わりの角笛。短く 1 回、そのあと長く */
const hornEnd = () => {
  const m = new Mixer(6.6, false);
  m.add(horn(6, [[0.02, 0.75, pitch("A3")], [1.0, 3, pitch("A3"), pitch("D4")]]), 0, 0.5, 0, 0.7);
  return m.finish({ room: 0.92, damp: 0.25 });
};
/** 鬼が見つけた瞬間。箏のかき上げから、弦と拍子木の一撃 */
const find = () => {
  const m = new Mixer(2.2, false);
  ["D4", "Eb4", "G4", "A4", "Bb4", "D5", "Eb5", "G5"].forEach((n, i) => m.add(instruments.koto(pitch(n), 0.5, 0.6 + i * 0.05), i * 0.016, 0.3, -0.3 + i * 0.08, 0.3));
  const hit = 0.14;
  for (const [n, pan] of [["D3", 0], ["A3", -0.4], ["D4", 0.3], ["A4", -0.3], ["D5", 0.4], ["Eb5", 0.1], ["A5", -0.1]] as const) m.add(instruments.stab(pitch(n), 0.32, 1), hit, 0.24, pan, 0.5);
  m.add(drums.taiko(1), hit, 0.6, 0, 0.3);
  m.add(drums.hyoshigi(1), hit, 0.4, 0.2, 0.7);
  m.add(drums.hyoshigi(0.8), hit + 0.16, 0.3, -0.2, 0.7);
  m.add(drums.kane(1), hit, 0.12, 0, 0.5);
  return m.finish({ room: 0.86 });
};

/** 名前 → 作り方と、音の大きさ [LUFS] */
const SOUNDS: Record<Tune | Effect, [() => Sides, number]> = {
  wait: [wait, -20],
  hide: [hide, -20],
  seek: [seek, -21],
  chase: [chase, -17],
  last: [last, -18],
  after: [after, -19],
  "horn-start": [hornStart, -15],
  "horn-end": [hornEnd, -15],
  find: [find, -15],
};
/** 曲や効果音を合成する。曲は、終わりから始まりへそのままつながる */
export const make = (name: Tune | Effect): Sides => {
  reseed([...name].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0);
  const [compose, lufs] = SOUNDS[name];
  return normalize(compose(), lufs);
};
