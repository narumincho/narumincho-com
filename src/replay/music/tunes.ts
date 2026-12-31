// 和風の版の BGM と、効果音の楽譜。ほかの版は electronic.ts と celtic.ts
import { CELTIC } from "./celtic.ts";
import { ELECTRONIC } from "./electronic.ts";
import { normalize } from "./loudness.ts";
import { comp, harmony, line, midi } from "./harmony.ts";
import { type Effect, effectOf, type Piece, type Tune, tuneOf, type Version, versionOf, VERSIONS } from "./list.ts";
import { Mixer } from "./mixer.ts";
import { repeat, rest, Song } from "./song.ts";
import { drums, hertz, horn, instruments, reseed, type Sides, sting } from "./synth.ts";

const FORMS = VERSIONS.japanese.tunes;

/*
 * どの曲にも、はじめの 4 度上がり (ラ → レ) から音階を上がって戻る、同じ主題 (レ ソ… ラ シ | ラ… / ラ レ… ミ ファ | ミ…) が出てくる。
 * 始まる前は長調でのんびりと、隠れる曲では忍び足で、探す曲では尺八でゆっくりと、追いかけでは金管で、残り 1 分では弦で長く、終わったあとはまた長調に戻る
 */

/** 始まる前。のんびりした箏と笛 */
const wait = () => {
  const s = new Song(FORMS.wait);
  const [a, b, c, d] = [
    harmony("G6 | D/F# | Em7 | Bm7 | Cmaj7 | G/B | Am7 | D7sus4 D7"),
    harmony("G6 | D/F# | Em7 | Bm7 | Cmaj7 | G/B Em7 | Am7 D7 | G6"),
    harmony("Cmaj7 | D/C | Bm7 | Em7 | Am7 | Bm7 | Cmaj7 | D7sus4 D7"),
    harmony("G6 | D/F# | Em7 | Bm7 | Cmaj7 | G/B Em7 | Am7 D7 | G6"),
  ];
  const all = [...a, ...b, ...c, ...d];
  const head = ["D4 _ G4! _ _ _ A4 B4", "A4 _ _ G4 D4 _ _ _", "E4 _ G4 _ _ _ A4 B4", "D5 _ _ B4 F#4 _ _ _"];
  const close = ["E5! _ _ D5 B4 _ A4 _", "G4 _ B4 _ E5 _ D5 B4", "C5 _ B4 A4 F#4 _ A4 _", "G4 _ _ _ _ _ - -"];
  s.play("koto", [...head, "E5! _ _ D5 B4 _ A4 _", "G4 _ A4 _ B4 _ D5 _", "C5 _ _ B4 A4 _ G4 E4", "A4 _ _ _ - - - -", ...head, ...close], { gain: 0.42, pan: -0.15, wet: 0.35, legato: 1.5, swell: [0.8, 1, 0.85, 1, 0.8] });
  s.play("koto", [...head, ...close], { from: 24, gain: 0.42, pan: -0.15, wet: 0.35, legato: 1.5, swell: [1, 1.05, 0.75] });
  // 笛は 2 回目に相づちを打ち、まんなかで主役になる
  s.play("flute", ["-", "- - - - A5 _ ~G5 ~F#5", "G5 _ _ _ _ _ - -", "- - - - D5 _ ~F#5 _", "G5 _ _ _ ~E5 _ _ _", "D5 _ _ _ ~G5 _ _ _", "E5 _ _ _ ~F#5 _ _ _", "D5 _ _ _ _ _ - -"], { from: 8, gain: 0.1, pan: 0.3, wet: 0.5, power: 0.55 });
  s.play("flute", [
    "E5 _ _ _ G5 _ ~E5 _", "F#5 _ _ ~E5 D5 _ ~A4 _", "D5 _ _ _ F#5 _ ~D5 _", "E5 _ _ ~D5 B4 _ _ _",
    "C5 _ _ _ E5 _ ~C5 _", "D5 _ _ ~E5 F#5 _ _ _", "G5 _ ~F#5 _ E5 _ ~D5 _", "A4 _ _ _ _ _ - -",
  ], { from: 16, gain: 0.17, pan: 0.15, wet: 0.45, power: 0.75, swell: [0.8, 1, 0.9, 1.1, 0.7] });
  s.play("flute", [...head, ...close], { from: 24, gain: 0.1, pan: 0.2, wet: 0.45, power: 0.65, shift: 12 });
  s.play("koto", line(c, "D4", ["a, b, c, d e, d, c, b,", "a, b, c, e d, c, b, -"], "a, b, c, d, a, b, c, d,"), { from: 16, gain: 0.26, pan: -0.35, wet: 0.35, legato: 1.8 });
  s.play("marimba", comp(all, "D4", 3, ["- x, - x, - x, x, -", "- x, - x, x, - x, -"], "- x, - x, - x, - x,"), { gain: 0.16, pan: 0.4, wide: 0.3, wet: 0.25 });
  // 「もういいかい」の呼びかけと返事
  s.play("bell", ["- - - - A5, A5, G5, A5"], { from: 7, gain: 0.12, pan: 0.45, wet: 0.5 });
  s.play("bell", ["- - - - G5, G5, E5, G5"], { from: 15, gain: 0.12, pan: -0.45, wet: 0.5 });
  s.play("bell", ["- - - - A5, A5, G5, A5"], { from: 23, gain: 0.12, pan: 0.45, wet: 0.5 });
  s.play("bell", ["B5, - - D6, - - - -", "A5, - - D6, - - - -", "G5, - - B5, - - - -", "F#5, - - B5, - - - -", "G5, - - B5, - - - -", "-", "-", "G5, B5, D6, G6, - - - -"], { from: 24, gain: 0.08, pan: 0.45, wet: 0.5 });
  s.play("pad", comp(all, "G4", 3, "x _ _ _", "x _ x _"), { gain: 0.1, wide: 1, wet: 0.4, legato: 1.05, swell: [0.7, 0.9, 1.1, 0.8] });
  s.play("strings", ["E4", "F#4", "F#4", "G4", "A4", "B4", "G4", "G4 F#4"], { from: 16, gain: 0.16, both: 0.5, wet: 0.45, legato: 1.03, power: 0.5, swell: [0.6, 1, 0.7] });
  s.play("bass", line(all, "E2", ["1 _ _ - 5, _ 1, -", "1 _ _ 5, - 1, 5, -"], "1 _ _ - 1 _ _ -"), { gain: 0.5, wet: 0.08 });
  s.beatOn("shaker", repeat([". - o - . - o ."], 32), { gain: 0.1, pan: 0.3 });
  s.beatOn("block", repeat(["- - - - o - - -", "- - - - o - - ."], 16), { gain: 0.1, pan: -0.4, wet: 0.3 });
  s.beatOn("taiko", [...rest(8), ...repeat(["o - - - - - . -"], 7), "o - - - . - o .", ...repeat(["o - - . - - . -"], 7), "o - - o . . o o", ...repeat(["o - - - . - . -"], 7), "o - - - - - - -"], { gain: 0.17, wet: 0.2 });
  return s.mixer.finish({ air: 0.4 });
};

/** 隠れているとき。忍び足の低音と、はじいた弦。場面の入れ替わりと同じ長さで、1 曲がちょうど終わる */
const hide = () => {
  const s = new Song({ ...FORMS.hide, swing: 0.24 });
  const intro = harmony("Dm | Dm/C | Bm7b5 | Bbmaj7");
  const a = harmony("Dm | Dm/C | Bm7b5 | Bbmaj7 | Gm | Dm/F | Em7b5 | A7");
  const b = harmony("Gm | Gm/F | Em7b5 | A7 | Dm | Dm/C | Bbmaj7 E7 | A7");
  const c = harmony("Dm | Eb/D | Dm | Eb/D | Gm | Eb | A7sus4 | A7");
  const end = harmony("Dm | Dm/C | Eb | A7");
  const tune = [
    "A3! - D4 - - - E4, F4", "E4 - D4 - A3 - - -", "A3! - D4 - - - E4, F4", "A4 - F4 - D4 - - -",
    "G4! - Bb4 - - - A4, G4", "A4 - F4 - D4 - - -", "G4! - E4 - Bb3 - D4 -", "C#4 - E4, - A3 - - -",
  ];
  const step = ["1! - 5, - 8 - 5, -", "1! - 5, - 1 - 3, 5,"];
  s.play("bass", [...line(intro, "D2", "1! - 5, - 1 - - -"), ...line(a, "D2", step), ...line(a, "D2", step), ...line(b, "D2", step, "1! - 5, - 1! - 5, -"), ...rest(8), ...line(a, "D2", step), ...line(end, "D2", ["1! - 5, - 8 - 5, -", "1! - 5, - 1 - 5, -", "1! - 5, - 1 - 5, -", "1! - - - - - - -"])], { gain: 0.5, wet: 0.1, legato: 0.7 });
  s.play("pizz", [...tune, ...tune], { from: 4, gain: 0.58, pan: -0.2, wet: 0.3, swell: [0.8, 1, 0.8, 1, 0.9] });
  s.play("pizz", tune, { from: 36, gain: 0.58, pan: -0.2, wet: 0.3 });
  for (const from of [12, 36]) s.play("marimba", tune, { from, gain: 0.14, pan: 0.35, wet: 0.3, shift: 12 });
  // 主題のすき間に、ファゴットがおどけて答える
  const reply = ["-", "- - - - - A2, D3 -", "-", "- - - - - F3, D3 -", "-", "- - - - - A2, D3 -", "-", "- - - - - G2, A2 -"];
  s.play("bassoon", reply, { from: 4, gain: 0.16, pan: 0.25, wet: 0.25, legato: 0.6 });
  s.play("bassoon", reply, { from: 36, gain: 0.16, pan: 0.25, wet: 0.25, legato: 0.6 });
  s.play("clarinet", [
    "F4 _ _ _ ~E4 _ _ _", "E4 _ _ _ ~D4 _ - -", "F4 _ _ _ ~D4 _ _ _", "D4 _ _ _ ~F4 _ - -",
    "D4 _ _ _ ~G4 _ _ _", "F4 _ _ _ ~A4 _ - -", "Bb4 _ _ _ ~G4 _ _ _", "E4 _ _ _ ~C#4 _ - -",
  ], { from: 12, gain: 0.14, pan: 0.1, wet: 0.4, power: 0.6, swell: [0.7, 1, 0.8, 1, 0.7] });
  s.play("strings", ["F4", "E4", "D4", "D4 F4", "G4", "F4 A4", "Bb4", "A4 G4"], { from: 36, gain: 0.18, both: 0.5, wet: 0.45, power: 0.5, legato: 1.03, swell: [0.7, 1, 0.8] });
  // まんなかは、低い管がゆっくり歩く
  s.play("bassoon", [
    "G2 _ Bb2 _ D3 _ G3 _", "F3 _ _ ~D3 Bb2 _ - -", "E3 _ G3 _ Bb3 _ ~G3 _", "A3 _ G3 E3 C#3 _ - -",
    "D3 _ F3 _ A3 _ ~F3 _", "E3 _ D3 _ C3 _ - -", "D3 _ F3 _ E3 _ G#3 _", "A3 _ E3 _ A2 _ - -",
  ], { from: 20, gain: 0.2, pan: 0.1, wet: 0.25, legato: 0.82, swell: [0.9, 1, 1.1, 0.8] });
  s.play("pizz", comp(b, "C4", 3, ["- x, - x, - x, - x,", "- x, - x, - x, x, -"], "- x, - x, - x, - x,"), { from: 20, gain: 0.3, pan: -0.3, wide: 0.4, wet: 0.3 });
  s.play("bell", ["-", "- - - - - - F5, D5", "-", "- - - - - - G5, E5", "-", "- - - - - - E5, D5", "-", "- - - - A5, E5, C#5, -"], { from: 20, gain: 0.1, pan: 0.45, wet: 0.5 });
  // 息をひそめるところ。主題がぽつぽつと聞こえ、時計だけが進む
  s.play("bell", ["A4 _ D5 _ _ _ E5 F5", "-", "A4 _ D5 _ _ _ Eb5 D5", "-", "D5 _ G5 _ _ _ A5 Bb5", "-", "A5 _ G5 _ E5 _ D5 _", "C#5 _ _ _ - - - -"], { from: 28, gain: 0.24, pan: 0.2, wet: 0.6, legato: 1.6 });
  s.play("clarinet", ["-", "- - G4 _ Bb4 _ ~G4 _", "-", "- - G4 _ Eb4 _ _ _", "-", "- - Bb4 _ G4 _ ~Eb4 _", "D4", "~C#4 _ _ _ _ _ - -"], { from: 28, gain: 0.17, pan: -0.15, wet: 0.45, power: 0.6 });
  s.play("tremolo", comp(c, "F4", 3, "x"), { from: 28, gain: 0.17, both: 0.6, wet: 0.5, legato: 1.02, power: 0.5, swell: [0.3, 0.5, 0.6, 1, 0.9] });
  s.play("pizz", line(c, "D2", ["1 - - - - - - -", "1 - - - - - 1, -"]), { from: 28, gain: 0.45, wet: 0.35 });
  s.beatOn("heart", repeat(["o . - - - - - -"], 8), { from: 28, gain: 0.3, wet: 0.05, swell: [0.5, 1] });
  // 出だしと終わり
  s.play("pizz", ["-", "- - - - A3, - D4, -", "-", "- - - - A3, - D4, F4"], { gain: 0.42, pan: -0.2, wet: 0.35 });
  s.play("pizz", ["A3! - D4 - - - E4, F4", "E4 - D4 - A3 - - -", "G4! - Eb4 - Bb3 - G3 -", "A3+E4! - - - - - - -"], { from: 44, gain: 0.46, pan: -0.2, wet: 0.35, swell: [1, 0.7, 1] });
  s.play("bassoon", ["-", "- - - - - A2, D3 -", "-", "A2! _ - - - - - -"], { from: 44, gain: 0.2, pan: 0.25, wet: 0.3, legato: 0.6 });
  const tap = ["o - - . - - o -", "- - . - o - - -"];
  s.beatOn("block", [...repeat(tap, 14), ...repeat(["o - - - . - - -"], 8), ...repeat(tap, 5), "o - - . - - o -", "o - - - - - - -"], { gain: 0.14, pan: 0.45, wet: 0.35 });
  s.beatOn("brush", [...rest(4), ...repeat(["- - o - - - o -"], 23), "- - o - - - o o", ...rest(8), ...repeat(["- - o - - - o -"], 11), "-"], { gain: 0.11, pan: -0.3 });
  s.beatOn("hat", [...rest(12), ...repeat([". - . . . - . ."], 16), ...rest(8), ...repeat([". - . . . - . ."], 8), ...rest(4)], { gain: 0.05, pan: 0.25 });
  s.beatOn("shime", [...rest(11), "- - - - . . o -", ...rest(7), "- - - - . . o -", ...rest(7), "o - . . o - - -", ...rest(7), "- - - - . o o x", ...rest(7), "- - - - . . o -"], { gain: 0.14, pan: -0.35, wet: 0.3 });
  return s.mixer.finish({ room: 0.8, drive: 1.1, air: 0.6 });
};

/** 探しているとき。低くのびる音の上に、箏と尺八。鬼の側から見た曲で、足音がだんだん近づく */
const seek = () => {
  const s = new Song(FORMS.seek);
  const b = harmony("Gm | Eb | D5 | D5 | Gm | Ebmaj7 | A7sus4 | A5");
  const c = harmony("Gm | Eb | Cm | D5 | Gm | Eb | A5 | D5");
  const [low, turn, east, minor] = ["D3 A3 D4 Eb4 D4 A3 G3, A3", "D3 A3 Bb3 A3 G3 Eb3 D3 -", "D3 G3 Bb3 Eb4 D4 Bb3 G3, Bb3", "D3 G3 Bb3 D4 G4 D4 Bb3, G3"];
  const theme = [low, turn, east, low, minor, east, low, turn];
  s.play("koto", [low, turn, low, "D3 A3 Bb3 A3 G3 Eb3 D3 _", ...theme], { gain: 0.32, pan: -0.25, wet: 0.45, legato: 1.8, swell: [0.7, 0.9, 1, 0.9] });
  s.play("koto", ["G3 Bb3 D4 G4 D4 Bb3 G3, Bb3", "G3 Bb3 Eb4 G4 Eb4 Bb3 G3, -", low, turn, "G3 Bb3 D4 G4 D4 Bb3 G3, Bb3", "G3 Bb3 D4 Eb4 G4 Eb4 D4, Bb3", "A3 D4 E4 G4 A4 G4 E4, D4", "A3 _ _ _ - - - -"], { from: 12, gain: 0.26, pan: -0.3, wet: 0.45, legato: 1.8 });
  s.play("koto", [low, turn, east, low, minor, east, "D3 A3 D4 _ Eb4 _ D4 _", "A3 _ _ _ D3 _ _ _"], { from: 28, gain: 0.3, pan: -0.25, wet: 0.5, legato: 1.8, swell: [1, 0.9, 0.6] });
  const call = ["A4 _ _ _ D5 _ _ _", "Eb5 _ ~D5 _ _ _ ~Bb4 _", "Bb4 _ _ _ ~G4 _ _ _", "A4 _ _ _ _ _ - -", "D5 _ _ _ G5 _ _ _", "Eb5 _ _ ~D5 Bb4 _ _ _", "A4 _ ~Bb4 _ ~A4 _ ~G4 _", "Eb4 _ ~D4 _ _ _ - -"];
  s.play("shakuhachi", call, { from: 4, gain: 0.29, pan: 0.2, wet: 0.55, power: 0.7, swell: [0.75, 1, 0.8, 1.1, 0.7] });
  // 低い弦の旋律へ移り、合唱が加わって盛り上がる
  s.play("cello", ["G3 _ _ _ Bb3 _ ~D4 _", "Eb4 _ _ ~D4 Bb3 _ _ _", "A3 _ _ _ ~Bb3 _ ~A3 _", "G3 _ ~A3 _ _ _ - -", "D4 _ _ _ G4 _ ~Bb4 _", "G4 _ _ ~Eb4 D4 _ _ _", "E4 _ _ _ ~D4 _ ~G4 _", "A4 _ _ _ _ _ _ _"], { from: 12, gain: 0.44, pan: -0.1, wet: 0.4, legato: 1, swell: [0.7, 0.9, 0.8, 1, 1.2] });
  s.play("choir", [...comp(b, "D4", 3, "x"), ...comp(c, "F4", 3, "x")], { from: 12, gain: 0.21, wide: 1, wet: 0.55, legato: 1.02, power: 0.7, swell: [0.3, 0.6, 1, 1, 0.7] });
  const climax = ["D5 _ _ _ G5 _ ~A5 ~Bb5", "Bb5 _ _ _ ~G5 _ _ _", "G5 _ _ _ ~Eb5 _ ~C5 _", "D5 _ _ _ _ _ ~A4 _", "Bb4 _ D5 _ G5 _ _ _", "G5 _ _ _ ~Eb5 _ ~Bb4 _", "A4 _ _ _ ~Bb4 _ ~A4 _", "D5 _ _ _ _ _ - -"];
  s.play("shakuhachi", climax, { from: 20, gain: 0.3, pan: 0.15, wet: 0.55, power: 0.85, swell: [1, 1.1, 0.9, 1.1, 0.8] });
  s.play("strings", climax, { from: 20, gain: 0.27, both: 0.5, wet: 0.45, legato: 1, shift: -12, swell: [1, 1.1, 0.9, 1.1, 0.7] });
  s.play("shakuhachi", ["-", "-", "-", "A4 _ _ _ ~Bb4 _ ~A4 _", "G4 _ _ _ D5 _ _ _", "Bb4 _ _ _ ~G4 _ _ _", "A4 _ ~G4 _ ~Eb4 _ _ _", "D4"], { from: 28, gain: 0.23, pan: 0.2, wet: 0.65, power: 0.6, swell: [0.8, 1, 0.7] });
  const calm = ["D2+A2", "D2+A2", "D2+Bb2", "D2+A2", "D2+G2", "D2+Bb2", "D2+A2", "D2+A2"];
  const storm = ["G2+D3", "Eb2+Bb2", "D2+A2", "D2+A2", "G2+D3", "Eb2+Bb2", "A2+E3", "A2+E3", "G2+D3", "Eb2+Bb2", "C2+G2", "D2+A2", "G2+D3", "Eb2+Bb2", "A2+E3", "D2+A2"];
  s.play("pad", [...repeat(["D2+A2"], 4), ...calm, ...storm, ...calm], { gain: 0.24, wide: 0.6, wet: 0.35, legato: 1.08 });
  // 足音のような低い弦
  s.play("spiccato", line([...b, ...c], "C2", ["1! - - 1, 1 - - -", "1! - - 1, 1 - 1, 1,"]), { from: 12, gain: 0.44, both: 0.3, wet: 0.25, swell: [0.4, 0.8, 1.1, 0.9] });
  s.play("tremolo", ["-", "-", "-", "- Eb5+A5", "-", "-", "-", "- Eb5+Bb5", "-", "-", "-", "- Eb5+A5"], { gain: 0.075, both: 0.8, wet: 0.7, power: 0.6 });
  s.play("tremolo", ["-", "-", "-", "- Eb5+A5", "-", "-", "D5+Eb5", "D5+A5"], { from: 28, gain: 0.075, both: 0.8, wet: 0.7, power: 0.6, swell: [1, 0.7] });
  s.beatOn("heart", [...repeat(["o . - - - - - -"], 12), ...repeat(["o . - - . - - -"], 8), ...rest(8), ...repeat(["o . - - - - - -"], 8)], { gain: 0.36, wet: 0.05 });
  s.beatOn("odaiko", [...rest(4), ...repeat(["-", "- - - - - - . o"], 4), ...repeat(["o - - - - - - -", "o - - - - - . o"], 4), "x - - . o - . -", "x - - . o - o .", "x - - . o - . -", "x - . . o - o o", "x - - . o - . -", "x - - . o - o .", "x - . o . o o o", "x - - - - - - -", ...repeat(["-", "- - - - - - . o"], 3), "-", "-"], { gain: 0.3, wet: 0.45 });
  s.beatOn("shime", [...repeat(["- - . - - - . -", "- - . - - . o -"], 3), "- - . - . - . .", ". . . . o o x -"], { from: 20, gain: 0.12, pan: 0.35, wet: 0.35 });
  s.beatOn("hyoshigi", [...rest(3), "- - - - o - - -", ...rest(3), "- - - - o - . -", ...rest(3), "- - - - o - - -", ...rest(7), "o - - - o - o -", ...rest(11), "- - - - o - - -", ...rest(3), "o - - - o - - - o - o - oooo"], { gain: 0.1, pan: 0.4, wet: 0.8 });
  s.mixer.add(drums.swell(1), s.time(80) - 1.75, 0.08, -0.2, 0.4);
  return s.mixer.finish({ room: 0.89, damp: 0.3, air: 0.6 });
};

/** 追いかけ。太鼓と速い弦。starts のどこから始めても、出だしになる */
const chase = () => {
  const s = new Song(FORMS.chase);
  const a = harmony("Dm | Dm/F | Bb | C | Dm | Dm/F | Gm7 | A7sus4 A7 | Dm | Dm/F | Bb | C | Gm7 | Bbmaj7 | Em7b5 A7 | Dm");
  const b = harmony("Bbmaj7 | C | Am7 | Dm | Gm7 | C7 | Fmaj7 | A7 | Bbmaj7 | C | Am7 | Dm | Gm7 | Em7b5 | A7sus4 | A7");
  const d = harmony("Em | Em/G | C | D | Em | C | A7sus4 | A7");
  // 16 分音符で走り続ける弦
  const run = ["a! a, b a, c! a, b a, d! a, c a, b! a, c a,", "a! a, b a, c! a, d a, c! a, b a, c! b, a b,"];
  const half = "a! a, b a, c a, b a, a! a, b a, c a, b a,";
  s.play("spiccato", line([...a, ...b], "A3", run, half), { gain: 0.38, both: 0.5, wet: 0.2, swell: [1, 0.9, 1, 0.85, 1] });
  s.play("spiccato", line(d, "A3", run, half), { from: 40, gain: 0.38, both: 0.5, wet: 0.2, swell: [0.95, 1.1] });
  const gallop = "1! 1, 1 8 1, 1 5 1,";
  const deep = [...line([...a, ...b], "D2", [gallop, "1! 1, 1 8 1, 1 5 3,"], "1! 1, 1 1, 1! 1, 1 1,"), "D2! - - D2 - - D2! -", "D2! - - D2 - - - -", "D2! - - D2 - - D2! -", "D2! - D2 - D2 - - -", "G2! - - G2 - - G2! -", "G2! - - G2 - - - -", "A2! - A2 - A2! - A2 -", "B2! - B2 - B2! B2 B2 B2", ...line(d, "D2", gallop)];
  s.play("bass", deep, { gain: 0.5, wet: 0.06, legato: 0.8 });
  s.play("spiccato", deep, { gain: 0.26, pan: 0.2, wet: 0.1 });
  // 主題
  const theme = ["A4 _ D5! _ _ _ E5 F5", "E5 _ D5 _ A4 _ _ _", "Bb4 _ D5! _ _ _ F5 _", "E5! _ _ D5 C5 _ G4 _"];
  const lead = [...theme, "A4 _ D5! _ _ _ E5 F5", "A5! _ F5 _ D5 _ _ _", "G5 _ Bb5! _ A5 _ G5 _", "E5! _ _ _ C#5 _ _ _", ...theme, "D5 _ G5! _ _ _ A5 Bb5", "A5! _ F5 _ D5 _ F5 _", "G5! _ E5 _ C#5 _ E5 _", "D5! _ _ _ _ _ - -"];
  s.play("brass", lead, { gain: 0.5, pan: 0.1, wet: 0.3, legato: 0.88, swell: [0.95, 1, 0.95, 1.1] });
  s.play("brass", lead.slice(8), { from: 8, gain: 0.13, both: 0.6, wet: 0.35, legato: 0.88, shift: -12 });
  s.play("shamisen", lead.slice(8), { from: 8, gain: 0.3, pan: -0.15, wet: 0.2 });
  s.play("strings", ["D5", "A4 F5", "F5 D5", "G5 E5", "Bb5 G5", "A5 F5", "G5 E5", "F5 _ _ _ _ _ - -"], { from: 8, gain: 0.26, both: 0.6, wet: 0.4, legato: 1.02 });
  // 空が開けるところ
  const open = [
    "D5 _ _ _ F5 _ ~D5 _", "E5 _ _ _ G5 _ _ _", "E5 _ _ _ C5 _ ~E5 _", "D5 _ _ _ _ _ ~A4 _", "Bb4 _ _ _ D5 _ ~F5 _", "E5 _ _ _ ~G5 _ _ _", "A5 _ _ _ ~F5 _ ~C5 _", "C#5 _ _ _ E5 _ _ _",
    "F5 _ _ _ D5 _ ~F5 _", "G5 _ _ _ ~E5 _ ~G5 _", "A5 _ _ _ ~G5 _ ~E5 _", "F5 _ _ _ ~E5 _ ~D5 _", "Bb5 _ _ _ ~A5 _ ~G5 _", "G5 _ _ _ ~E5 _ ~Bb4 _", "D5 _ _ _ E5 _ ~G5 _", "A5 _ _ _ _ _ _ _",
  ];
  s.play("strings", open, { from: 16, gain: 0.48, both: 0.35, wet: 0.4, legato: 1.02, swell: [0.9, 1, 0.9, 1.1, 1.2] });
  s.play("strings", open.slice(8), { from: 24, gain: 0.2, pan: 0.3, wet: 0.4, legato: 1.02, shift: 12 });
  s.play("brass", comp(b, "D4", 3, ["x! _ - x, - - x -", "x! _ - x, - x, x -"]), { from: 16, gain: 0.11, wide: 0.8, wet: 0.3, swell: [0.7, 0.9, 0.8, 1.2] });
  // 太鼓と三味線だけになって、もう一度かけ上がる
  s.play("shamisen", [
    "D4! D4 Eb4 D4 G4! - A4 -", "Bb4! A4 G4 Eb4 D4 - - -", "D4! D4 Eb4 D4 G4! - A4 -", "D5! Bb4 A4 G4 A4 - - -",
    "G4! G4 A4 G4 Bb4! - D5 -", "Eb5! D5 Bb4 A4 G4 - - -", "A4! A4 Bb4 A4 C#5! - E5 -", "F#5! E5 D#5 B4 A4! B4 D#5 F#5",
  ], { from: 32, gain: 0.38, pan: -0.1, wet: 0.25 });
  s.play("brass", ["-", "- - - - D4+A4! _ - -", "-", "- - - - A3+E4! _ - -", "-", "- - - - G3+D4! _ - -", "A3+E4 _ _ _ _ _ _ _", "B3+F#4 _ _ _ B3+D#4! - - -"], { from: 32, gain: 0.16, wide: 0.5, wet: 0.35 });
  s.play("tremolo", ["-", "-", "-", "-", "D5+G5", "D5+G5", "E5+A5", "D#5+B5"], { from: 32, gain: 0.2, both: 0.6, wet: 0.4, swell: [0.3, 0.3, 0.6, 1.2] });
  // 1 音高くなった主題
  const high = ["B4 _ E5! _ _ _ F#5 G5", "F#5 _ E5 _ B4 _ _ _", "C5 _ E5! _ _ _ G5 _", "F#5! _ _ E5 D5 _ A4 _", "B4 _ E5! _ _ _ F#5 G5", "C6! _ G5 _ E5 _ G5 _", "A5! _ _ _ G5 _ E5 _", "C#5! _ E5 _ A5! _ _ _"];
  s.play("brass", high, { from: 40, gain: 0.5, pan: 0.1, wet: 0.3, legato: 0.88, swell: [1, 1.1] });
  s.play("strings", high, { from: 40, gain: 0.3, both: 0.5, wet: 0.35, legato: 0.95 });
  s.play("shamisen", high, { from: 40, gain: 0.28, pan: -0.15, wet: 0.2 });
  const beat = ["x - - o - - x -", "x - - o - x o -"];
  s.beatOn("kick", [...repeat(beat, 16), ...rest(8), ...repeat(beat, 4)], { gain: 0.3, wet: 0.04 });
  const back = [...repeat(["- - x - - - x -"], 7), "- - x - - o x o"];
  s.beatOn("snare", [...back, ...repeat(["- - x - - - x -"], 7), "- - x - x o x x", ...back, ...repeat(["- - x - - - x -"], 6), "- - x - o - x o", "o-o-o-o-ooooxxxx", ...rest(8), ...repeat(["- - x - - - x -"], 7), "- - x - xoxoxxxx"], { gain: 0.25, pan: 0.05, wet: 0.18 });
  s.beatOn("hat", [...repeat(["o . x . o . x ."], 32), ...rest(8), ...repeat(["o . x . o . x ."], 8)], { gain: 0.09, pan: 0.3 });
  s.beatOn("shime", [...repeat([". . x . . x . . x . . x . . x ."], 16), ...repeat([". - x - . - x - . - x - . . x ."], 16), ...repeat([". . o . . o . . o . . o . . o ."], 6), "o . o . o . o . oooo oooo", "xxxxxxxxxxxxxxxx", ...repeat([". . x . . x . . x . . x . . x ."], 8)], { gain: 0.1, pan: -0.4, wet: 0.2 });
  s.beatOn("taiko", [...repeat(["x - - - - - - -", "- - - - - - o o", "x - - - - - - -", "- - - - x - x x"], 8), ...repeat(["x - o o x - o -", "x - o o x o x o"], 3), "x o x o x o x o", "x x x x x x x x", ...repeat(["x - - o - - o -", "x - - o - o x x"], 4)], { gain: 0.23, wet: 0.28 });
  s.beatOn("odaiko", Array.from({ length: FORMS.chase.bars }, (_, i) => (i % 16 === 0 || i === 40 ? "x - - - - - - -" : i % 8 === 0 ? "o - - - - - - -" : "-")), { gain: 0.28, wet: 0.3 });
  s.beatOn("tom", [...repeat(["- o - o - - o -", "- - o o - o x -"], 3), "- o - o - - o -", "oooo oooo xxxx xxxx"], { from: 32, gain: 0.28, pan: 0.25, wet: 0.25 });
  s.beatOn("cymbal", Array.from({ length: FORMS.chase.bars }, (_, i) => (i % 16 === 0 || i === 40 ? "x" : i % 8 === 0 && i !== 40 ? "o" : "-")), { gain: 0.09, pan: -0.25, wet: 0.3 });
  for (const bar of [16, 32, 40, 48]) s.mixer.add(drums.swell(1), s.time(bar * 4) - 1.75, 0.06, 0.2, 0.3);
  return s.mixer.finish({ room: 0.76, drive: 1.35, air: 0.4 });
};

/** 残り 1 分。時計の音に合わせて、少しずつ高く、にぎやかになる。ちょうど 60 秒 */
const last = () => {
  const s = new Song(FORMS.last);
  const chords = harmony("Dm | Bb | Gm | A7sus4 A7 | Dm/F | Bb | Gm6 | A7");
  s.beatOn("tick", repeat(["x - . - o - . -"], 32), { gain: 0.26, pan: 0.2, wet: 0.35 });
  s.beatOn("tock", repeat(["- - x - - - x -"], 32), { gain: 0.21, pan: -0.2, wet: 0.35 });
  // はじめは低い弦と時計だけ
  s.play("spiccato", repeat(["D3! D3, Eb3 D3, D3! D3, F3 Eb3,", "D3! D3, Eb3 D3, G3! F3, Eb3 D3,"], 4), { gain: 0.32, both: 0.3, wet: 0.2, swell: [0.6, 0.8, 1.1] });
  s.play("bass", repeat(["D2 - - - D2, - - -"], 8), { gain: 0.6, wet: 0.1 });
  s.beatOn("heart", repeat(["o . - - o . - -"], 8), { gain: 0.45, wet: 0.05 });
  s.play("tremolo", ["-", "-", "-", "-", "D4+A4", "D4+A4", "Eb4+Bb4", "E4+A4 C#4+A4"], { gain: 0.22, both: 0.6, wet: 0.45, legato: 1.02, swell: [0.3, 0.3, 0.6, 1.2] });
  s.play("koto", ["-", "- - - - A4 _ D5 _", "-", "D5 _ Eb5 _ D5 _ - -", "-", "- - - - A4 _ D5 _", "-", "A4 _ Bb4 _ A4 _ - -"], { gain: 0.24, pan: 0.3, wet: 0.55, legato: 1.5 });
  const melody = ["A4 _ _ _ D5 _ _ _", "F5 _ _ _ ~E5 _ ~D5 _", "Bb4 _ _ _ D5 _ ~G5 _", "E5 _ _ _ ~C#5 _ _ _", "D5 _ _ _ F5 _ ~A5 _", "Bb5 _ _ _ ~A5 _ ~F5 _", "G5 _ _ _ ~E5 _ ~G5 _", "A5 _ _ _ _ _ _ _"];
  // 8 小節ごとに 1 音ずつ高くなる
  [[8, 0], [16, 2], [24, 4]].forEach(([from, shift], n) => {
    const pulse = line(chords, "D2", ["1! 1, 1 1, 8 1, 5 1,", "1! 1, 1 1, 8 1, 5 3,"], "1! 1, 1 1, 1! 1, 1 1,");
    s.play("bass", pulse, { from, shift, gain: 0.58, wet: 0.08, legato: 0.8 });
    s.play("spiccato", pulse, { from, shift: shift! + 12, gain: 0.32, both: 0.3, wet: 0.15 });
    s.play("strings", melody, { from, shift, gain: 0.48 + n * 0.03, both: 0.35, wet: 0.4, legato: 1.02, swell: [0.85, 1, 0.95, 1.15] });
    s.play("choir", comp(chords, "D4", 3, "x", "x x"), { from, shift, gain: 0.2 + n * 0.04, wide: 1, wet: 0.45, legato: 1.02, swell: [0.8, 1.1] });
    if (n > 0) s.play("strings", melody, { from, shift: shift! + 12, gain: 0.2, pan: 0.25, wet: 0.4, legato: 1.02 });
    if (n > 0) s.play("brass", comp(chords, "A3", 3, "x! _ - x, - - x -", "x! _ - x, x! _ - x,"), { from, shift, gain: 0.17, wide: 0.8, wet: 0.3 });
    if (n > 1) s.play("spiccato", line(chords, "A3", "c! a, b a, c! a, b a, d! a, c a, b! a, c a,", "c! a, b a, c a, b a, c! a, b a, c a, b a,"), { from, shift, gain: 0.28, both: 0.6, wet: 0.2 });
    // 次の 8 小節へ、ティンパニと弦がかけ上がる
    s.play("timpani", ["A2, A2, A2, A2, A2, A2, A2, A2, A2 A2 A2 A2 A2! A2! A2! A2!"], { from: from! + 7, shift, gain: 0.24, pan: -0.1, wet: 0.3, power: 0.85 });
  });
  s.play("timpani", ["D2! - - - - - - -", "-", "-", "A2 - - - - - - -", "D2! - - - - - - -", "-", "-", "A2, A2, A2 A2 A2 A2! A2! A2!"], { gain: 0.27, pan: -0.1, wet: 0.35 });
  s.beatOn("taiko", [...rest(7), "- - - - o - x -", ...repeat(["x - - - - - o -", "o - - - - - o o"], 4), ...repeat(["x - - o x - - o"], 7), "x - - o x o x x", ...repeat(["x - o o x - o o"], 7), "x-x-x-x-x-x-xxxx"], { gain: 0.25, wet: 0.3 });
  s.beatOn("odaiko", Array.from({ length: 32 }, (_, i) => (i % 8 === 0 ? "x" : i > 15 && i % 4 === 0 ? "o" : "-")), { gain: 0.33, wet: 0.35 });
  s.beatOn("snare", [...repeat(["- - o - - - o -"], 7), "- - o - o - o o", ...repeat(["- - x - - - x ."], 7), "o-o-o-o-oooooxxx"], { from: 16, gain: 0.22, wet: 0.2 });
  s.beatOn("hat", repeat(["o . o . o . o ."], 24), { from: 8, gain: 0.07, pan: 0.3, swell: [0.6, 1] });
  s.beatOn("cymbal", [...rest(8), "o", ...rest(7), "x", ...rest(7), "x"], { gain: 0.12, pan: -0.2, wet: 0.3 });
  for (const bar of [8, 16, 24, 32]) s.mixer.add(drums.swell(1), s.time(bar * 4) - 1.75, 0.07, 0.2, 0.3);
  return s.mixer.finish({ room: 0.8, drive: 1.2, air: 0.55 });
};

/** 終わったあと。お祭りのように、ほっとして明るく */
const after = () => {
  const s = new Song({ ...FORMS.after, swing: 0.12 });
  const a = harmony("G | D/F# | Em7 | C | G/B | C | Am7 D7 | G");
  const b = harmony("Em | C | G | D/F# | Em | C | Am7 | D7sus4 D7");
  const all = [...a, ...a, ...b, ...a];
  const tune = [
    "D4 _ G4! _ _ _ A4 B4", "A4 _ _ F#4 D4 _ _ _", "E4 _ G4 _ B4 _ D5 _", "E5! _ _ D5 C5 _ G4 _",
    "D5! _ _ B4 G4 _ A4 B4", "C5 _ _ B4 A4 _ G4 E4", "A4 _ C5 B4 A4 _ F#4 _", "G4 _ _ _ _ _ - -",
  ];
  const second = [
    "E5! _ _ E5 D5 _ B4 _", "C5! _ _ D5 E5 _ G5 _", "D5! _ _ _ B4 _ G4 _", "A4 _ _ _ D4 E4 F#4 A4",
    "B4! _ _ B4 G4 _ B4 _", "E5 _ _ D5 C5 _ _ _", "C5 _ E5 _ G5 _ E5 _", "D5 _ _ _ F#5 _ - -",
  ];
  s.play("koto", [...tune, ...tune, ...second, ...tune], { gain: 0.42, pan: -0.2, wet: 0.3, legato: 1.3, swell: [0.85, 0.95, 0.95, 1, 1] });
  s.play("flute", tune, { from: 8, gain: 0.15, pan: 0.2, wet: 0.4, shift: 12 });
  s.play("flute", second, { from: 16, gain: 0.13, pan: 0.2, wet: 0.4, shift: 12 });
  s.play("flute", tune, { from: 24, gain: 0.16, pan: 0.2, wet: 0.4, shift: 12 });
  // 弦が下で支え、最後の回は金管も入ってにぎやかに終わる
  s.play("strings", ["B4", "A4", "G4", "G4", "B4", "E4 G4", "E4 F#4", "D4", "G4", "E4 G4", "B4", "A4", "G4 B4", "C5", "C5 E5", "D5 C5", "B4", "A4 D5", "G4 B4", "C5", "D5", "E5 C5", "C5 A4", "B4 _ _ _ _ _ - -"], { from: 8, gain: 0.19, both: 0.55, wet: 0.45, legato: 1.03, power: 0.6, swell: [0.6, 0.9, 0.9, 1.1] });
  s.play("clarinet", comp(b, "B4", 2, "x _ _ _ x _ x _", "x _ _ _ x _ _ _"), { from: 16, gain: 0.09, wide: 0.4, wet: 0.35 });
  s.play("brass", comp(a, "D4", 3, ["x _ - - - x, x -", "x _ - - - - x, -"], "x _ - - x _ - -"), { from: 24, gain: 0.13, wide: 0.8, wet: 0.35, power: 0.6 });
  s.play("marimba", line(all, "G3", "a, - b c, - b c -", "a, - b c, a, - b c,"), { gain: 0.24, pan: 0.4, wet: 0.2 });
  s.play("bell", ["-", "- - - - - - D6, A5", "-", "- - - - - - E6, C6", "-", "-", "-", "G5, B5, D6, G6, - - - -"], { from: 24, gain: 0.09, pan: 0.45, wet: 0.5 });
  s.play("bell", ["- - - - - - D6, B5", "-", "- - - - - - B5, G5", "-", "- - - - - - D6, B5", "-", "-", "G5, B5, D6, - - - - -"], { from: 8, gain: 0.08, pan: 0.45, wet: 0.5 });
  s.play("bass", line(all, "E2", ["1! _ - 1, 5 _ 1, -", "1! _ - 1, 5 _ 3, 5,"], "1! _ - 1, 1! _ - 1,"), { gain: 0.55, wet: 0.08 });
  s.play("pad", comp(all, "A4", 3, "x", "x x"), { gain: 0.09, wide: 1, wet: 0.4, legato: 1.05 });
  s.beatOn("taiko", [...repeat(["x - - - o - - -", "x - - - o - o -"], 4), ...repeat(["x - - o - o - -", "x - - o - o o -"], 3), "x - - o - o - -", "x - o - x o x o", ...repeat(["x - - o - o - -", "x - - o - o o -"], 3), "x - - - x - - -", "x - x - x o x x", ...repeat(["x - - o o o - -", "x - - o - o o o"], 3), "x - - o - o - -", "x - x - x - - -"], { gain: 0.23, wet: 0.2 });
  s.beatOn("odaiko", Array.from({ length: 32 }, (_, i) => (i % 8 === 0 ? "x" : "-")), { gain: 0.2, wet: 0.35 });
  s.beatOn("shime", [...rest(8), ...repeat(["- . o . - . o o"], 23), "- . o . o - - -"], { gain: 0.12, pan: -0.35, wet: 0.2 });
  s.beatOn("clap", [...rest(16), ...repeat(["- - o - - - o -"], 15), "- - o - o - - -"], { gain: 0.32, pan: 0.1, wet: 0.3 });
  s.beatOn("kane", [...rest(4), ...repeat(["o - . . o - . -"], 27), "o - . . o - - -"], { gain: 0.035, pan: 0.45, wet: 0.3 });
  s.beatOn("shaker", repeat([". - o - . - o ."], 32), { gain: 0.1, pan: 0.3 });
  s.beatOn("cymbal", [...rest(8), "o", ...rest(7), "o", ...rest(7), "x"], { gain: 0.09, pan: -0.25, wet: 0.35 });
  return s.mixer.finish({ air: 0.4, drive: 1.1 });
};

const pitch = (name: string) => hertz(midi(name));
/** 角笛の音に、近くの壁からの反射と、短い響きを付ける */
const blow = (seconds: number, list: Parameters<typeof horn>[1]) => {
  const m = new Mixer(seconds, false);
  const wave = horn(seconds, list);
  m.add(wave, 0, 0.5, 0, 0.16);
  m.add(wave, 0.075, 0.075, -0.6, 0.06);
  m.add(wave, 0.108, 0.075, 0.6, 0.06);
  return m.finish({ room: 0.8, damp: 0.25 });
};
/** 角笛「沈思」(Ponder)。低いドを短く 2 回吹いてから、ソへ上がって長くのばす */
const ponder = () => {
  const low = [0, -2, -4, -7, -9, -11, -22, -21, -19, -20, -17, -20, -25, -29];
  const thin = [0, -11, -8, 0, -5, -14, -23, -29, -31, -29, -31, -40, -36];
  const high = [-4, 1, -15, -1, 0, -7, -16, -14, -26, -23, -20, -22, -30, -33, -32, -29, -31, -31, -30, -29];
  return blow(3.6, [
    { at: 0.055, length: 0.235, f: 130.8, from: 138, tone: low, level: [1, 0], air: 0.16 },
    { at: 0.51, length: 0.12, f: 132, from: 132, tone: thin, level: [0, 0], air: 0.16 },
    { at: 0.835, length: 0.08, f: 133.5, from: 135, tone: thin, level: [1, 1], air: 0.16 },
    { at: 0.925, length: 1.39, f: 196, from: 193.5, tone: high, level: [1, 0] },
  ]);
};
/** 角笛「歌声」(Sing)。下からドへしゃくって短く吹き、もう一度長くのばす */
const sing = () => {
  const high = [0, -12, -21, -18, -21, -28, -40, -32, -34, -31, -33, -36, -35, -39, -41, -40, -41, -42];
  const short = [0, -10, -19, -11, -33, -32, -34, -36, -32, -33, -36, -39];
  return blow(2.6, [
    { at: 0.008, length: 0.09, f: 194, from: 193, tone: [-3, 0, -13, -7, -11, -21, -23, -29, -26, -27, -34], level: [-5, -5], air: 0.06 },
    { at: 0.13, length: 0.12, f: 262, from: 254, tone: short, level: [1, 1], air: 0.06 },
    { at: 0.545, length: 0.965, f: 261.6, from: 254, tone: high, level: [1, -1] },
  ]);
};
/** 鬼が見つけた瞬間。潜入ゲームの警告音のように、前ぶれなく鋭くぶつかる和音で、はっとさせる */
const find = () => {
  const m = new Mixer(2, false);
  // 半音と、増 4 度でぶつかる高い音
  for (const [n, power, pan] of [["A5", 0.8, -0.35], ["Eb6", 1, 0.3], ["E6", 0.7, -0.1]] as const) m.add(sting(pitch(n), power), 0, 0.42, pan, 0.35);
  for (const [n, pan] of [["A4", -0.5], ["Eb5", 0.5], ["A5", -0.3], ["Bb5", 0.3], ["Eb6", 0]] as const) m.add(instruments.stab(pitch(n), 0.2, 1), 0, 0.34, pan, 0.4);
  for (const [n, pan] of [["D3", -0.2], ["Ab3", 0.2]] as const) m.add(instruments.brass(pitch(n), 0.2, 1), 0, 0.14, pan, 0.3);
  m.add(drums.hyoshigi(1), 0, 0.4, 0.1, 0.5);
  m.add(drums.taiko(1), 0, 0.18, 0, 0.2);
  return m.finish({ room: 0.84, damp: 0.2, drive: 1.6, air: 0.3 });
};
/** 得点したとき。ライトが点くのに合わせて、明るい和音をかけ上がる */
const goal = () => {
  const m = new Mixer(2.4, false);
  ["D5", "F#5", "A5", "D6"].forEach((n, i) => {
    m.add(instruments.marimba(pitch(n), 0.6, 0.9), i * 0.07, 0.4, -0.3 + i * 0.2, 0.4);
    m.add(instruments.koto(pitch(n), 1.2, 0.7), i * 0.07, 0.25, 0.3 - i * 0.2, 0.4);
  });
  m.add(drums.taiko(0.9), 0, 0.5, 0, 0.3);
  m.add(drums.kane(0.8), 0.21, 0.1, 0.1, 0.5);
  return m.finish({ room: 0.86 });
};

/** 場面ごとの、曲の大きさ [LUFS]。どの版でも同じにする */
const LEVELS: Record<Tune, number> = { wait: -20, hide: -20, seek: -21, chase: -17, last: -18, after: -19 };
const MUSIC: Record<Version, Record<Tune, () => Sides>> = { japanese: { wait, hide, seek, chase, last, after }, electronic: ELECTRONIC, celtic: CELTIC };
/** 効果音の作り方と、大きさ [LUFS] */
const EFFECTS: Record<Effect, [() => Sides, number]> = { ponder: [ponder, -15], sing: [sing, -15], find: [find, -14], goal: [goal, -16] };
const partsOf = (name: Piece | Effect): [name: string, compose: () => Sides, lufs: number] => {
  const effect = effectOf(name);
  if (effect) return [effect, ...EFFECTS[effect]];
  const [versionName, tuneName] = name.split("/");
  const [version, tune] = [versionOf(versionName), tuneOf(tuneName)];
  if (!version || !tune) throw new Error(`${name} という曲はありません`);
  return [tune, MUSIC[version][tune], LEVELS[tune]];
};
/** 曲や効果音を合成する。曲は、終わりから始まりへそのままつながる */
export const make = (sound: Piece | Effect): Sides => {
  const [name, compose, lufs] = partsOf(sound);
  reseed([...name].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0);
  return normalize(compose(), lufs);
};
