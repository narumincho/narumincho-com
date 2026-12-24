// ケルトの版の BGM の楽譜。6 曲とも、アイルランドやスコットランドの違う踊りの形を借りている
import type { Tune } from "../data.ts";
import { comp, harmony, line } from "./harmony.ts";
import { VERSIONS } from "./list.ts";
import { repeat, rest, Song } from "./song.ts";
import type { Sides } from "./synth.ts";

const FORMS = VERSIONS.celtic.tunes;

/*
 * ほかの版と同じ主題 (4 度上がってから、音階を上がって戻る) を、笛やフィドルの得意なニ長調 (ラ レ… ミ ファ# | ミ… レ ラ) と、
 * ホ短調 (シ ミ… ファ# ソ | ファ#… ミ シ) に移して使う。旋律はどれも、この版のために書いたもので、昔からある曲ではない
 */

/** 始まる前。ハープと低い笛のワルツ */
const wait = () => {
  const s = new Song({ ...FORMS.wait, pulses: 3 });
  const a = harmony("D | A/C# | Bm | G | D/F# | G | Em7 | A | D | A/C# | Bm | G | D/F# | G A | D | D");
  const b = harmony("G | D/F# | Em7 | A | Bm | F#m | G | A | G | D/F# | Em7 | A | Bm | G A | D | D");
  const all = [...a, ...b, ...a];
  const tune = [
    "A4 _ D5! _ E5 F#5", "E5 _ _ C#5 A4 _", "B4 _ D5! _ E5 F#5", "G5 _ _ F#5 D5 _", "F#5 _ A5! _ F#5 D5", "E5 _ D5 _ B4 _", "B4 _ _ D5 E5 _", "E5 _ _ _ _ _",
    "A4 _ D5! _ E5 F#5", "E5 _ _ C#5 A4 _", "B4 _ D5! _ E5 F#5", "G5 _ _ F#5 E5 D5", "F#5 _ A5! _ B5 A5", "G5 _ F#5 E5 _ C#5", "D5 _ _ _ _ _", "D5 _ _ _ - -",
  ];
  const second = [
    "B4 _ _ A4 G4 _", "A4 _ _ F#4 D4 _", "G4 _ _ F#4 E4 _", "C#4 _ E4 _ A4 _", "B4 _ _ ~C#5 D5 _", "C#5 _ ~A4 _ F#4 _", "B4 _ _ ~A4 G4 _", "A4 _ _ _ ~E4 _",
    "B4 _ _ A4 G4 B4", "A4 _ _ F#4 D4 F#4", "G4 _ _ F#4 E4 G4", "E4 _ _ ~C#4 A3 _", "D4 _ F#4! _ A4 B4", "G4 _ F#4 E4 _ C#4", "D4 _ _ _ _ _", "~D4 _ _ _ - -",
  ];
  s.play("harp", tune, { gain: 0.46, pan: 0.1, wet: 0.4, legato: 2, swell: [0.85, 1, 0.9, 1, 0.8] });
  s.play("harp", tune, { from: 32, gain: 0.42, pan: 0.1, wet: 0.4, legato: 2 });
  // ハープの左手。低い音から、和音をなぞって上がる
  s.play("harp", line(all, "D3", ["- - c, d, e, d,", "- - b, d, c, -"], "- - c, - - c,"), { gain: 0.3, pan: -0.2, wet: 0.4, legato: 2.5, swell: [0.8, 1, 0.9] });
  s.play("harp", line(all, "D2", "1 _ _ _ _ _", "1 _ _ 1 _ _"), { gain: 0.42, pan: -0.1, wet: 0.3, legato: 1.3 });
  s.play("lowwhistle", second, { from: 16, gain: 0.25, pan: 0.05, wet: 0.5, power: 0.75, legato: 1, swell: [0.8, 1, 0.9, 1.1, 0.7] });
  s.play("whistle", ["B5 _ _ ^A5 G5 B5", "A5 _ _ F#5 D5 _", "G5 _ _ F#5 E5 _", "- - - - - -", "D5 _ F#5 _ A5 B5", "^G5 _ F#5 E5 _ C#5", "D5 _ _ _ _ _", "- - - - F#5 G5"], { from: 24, gain: 0.1, pan: 0.3, wet: 0.5, power: 0.65 });
  s.play("whistle", tune.map((bar) => bar.replace(/(^| )([A-G]#?\d)!/, "$1^$2!")), { from: 32, gain: 0.13, pan: 0.25, wet: 0.45, power: 0.7, shift: 12, swell: [0.8, 1, 1, 0.7] });
  s.play("fiddle", [
    "F#4 _ _ _ ~A4 _", "C#5 _ _ _ ~A4 _", "B4 _ _ _ ~F#4 _", "B4 _ _ _ ~G4 _", "A4 _ _ _ ~D5 _", "B4 _ _ _ ~G4 _", "G4 _ _ _ ~B4 _", "C#5 _ _ _ ~A4 _",
    "F#4 _ _ _ ~A4 _", "C#5 _ _ _ ~A4 _", "B4 _ _ _ ~F#4 _", "B4 _ _ _ ~G4 _", "A4 _ _ _ ~D5 _", "B4 _ _ A4 _ ~G4", "F#4 _ _ _ _ _", "- - - - - -",
  ], { from: 32, gain: 0.26, pan: -0.25, wet: 0.45, power: 0.6, legato: 1, swell: [0.7, 1, 0.9, 1, 0.6] });
  s.play("guitar", comp([...b, ...a], "D4", 3, "- - x, _ x, _", "- - x, - - x,"), { from: 16, gain: 0.16, pan: 0.35, wide: 0.3, wet: 0.25, strum: 0.012 });
  s.play("strings", comp([...b, ...a], "F#4", 3, "x", "x x"), { from: 16, gain: 0.1, wide: 0.9, wet: 0.5, legato: 1.04, power: 0.5, swell: [0.5, 0.9, 1, 0.9] });
  s.beatOn("bodhran", [...rest(32), ...repeat(["o - - - . -", "o - - . - ."], 7), "o - - - . -", "o - - - - -"], { gain: 0.24, wet: 0.2 });
  s.beatOn("shaker", [...rest(16), ...repeat(["- - . - . -"], 31), "-"], { gain: 0.12, pan: 0.3 });
  return s.mixer.finish({ room: 0.86, damp: 0.35, air: 0.35 });
};

/** 隠れているとき。スリップジグ (8 分の 9 拍子)。場面の入れ替わりと同じ長さで、1 曲がちょうど終わる */
const hide = () => {
  const s = new Song({ ...FORMS.hide, pulses: 3, lilt: 0.05 });
  const a = harmony("Em | D | Em | Bm | Em | C | D | Em D Em");
  const b = harmony("A | Em | D | Bm | A | Em/G | D | Em");
  const calm = harmony("Em | Em | Cmaj7 | Cmaj7 | Am7 | Am7 | B7sus4 | B7");
  const all = [...a, ...a, ...b, ...calm, ...a, ...b];
  const tune = ["B3! - E4 - - F#4 G4 F#4 E4", "F#4! - D4 - - D4 A3 - D4", "B3! - E4 - - F#4 G4 - A4", "B4! - A4 F#4 - D4 B3 - -", "B3! - E4 - - F#4 G4 F#4 E4", "G4! - E4 - - E4 C4 - E4", "F#4! - A4 D4 - F#4 A4 - F#4", "G4! - F#4 E4 - D4 E4 - -"];
  const second = ["E4 _ A4! _ _ B4 C#5 _ A4", "^B4 _ G4 _ _ E4 _ _ _", "A4 _ F#4 D4 _ F#4 A4 _ D5", "^B4 _ _ ~F#4 _ _ - - -", "C#5! _ A4 _ _ C#5 E5 _ C#5", "^B4 _ G4 E4 _ G4 B4 _ _", "A4! _ G4 F#4 _ E4 D4 _ F#4", "^E4 _ _ _ _ _ _ _ -"];
  // 出だし。低い弦の上で、主題のはじめだけが聞こえる
  s.play("cello", repeat(["E2+B2"], 4), { gain: 0.18, wide: 0.5, wet: 0.4, legato: 1.05, power: 0.45, swell: [0.6, 1] });
  s.play("harp", ["-", "- - - - - - B3, - E4", "-", "- - - B3, - E4 F#4 - G4"], { gain: 0.42, pan: -0.2, wet: 0.5, legato: 2 });
  for (const from of [4, 12, 36]) s.play("bouzouki", tune, { from, gain: 0.4, pan: -0.15, wet: 0.25, legato: 0.8, power: 0.75, swell: [0.85, 1, 0.9] });
  for (const from of [12, 36]) s.play("harp", tune, { from, gain: 0.26, pan: 0.3, wet: 0.45, shift: 12, legato: 1.6 });
  s.play("bass", [...repeat(["E2! - - - - - - - -"], 4), ...line(all, "E2", ["1! - - - - 5, 1 - -", "1! - - 1 - - 5, - 1,"], "1! - - 1 - - 1 - -").map((bar, i) => (i >= 24 && i < 32 ? "-" : bar)), "E2! - - - - B2, E2 - -", "D2! - - - - A2, D2 - -", "E2! - - - - B2, E2 - -", "E2! - - - - - - - -"], { gain: 0.42, wet: 0.1, legato: 0.8 });
  s.play("lowwhistle", ["G4 _ _ _ _ _ ~B4 _ _", "A4 _ _ _ _ _ ~F#4 _ _", "G4 _ _ _ _ _ ~E4 _ _", "F#4 _ _ _ _ _ ~D4 _ _", "E4 _ _ ~G4 _ _ ~B4 _ _", "C5 _ _ _ _ _ ~G4 _ _", "A4 _ _ _ _ _ ~D5 _ _", "~B4 _ _ ~A4 _ _ ~G4 _ _"], { from: 12, gain: 0.15, pan: 0.1, wet: 0.5, power: 0.6, legato: 1, swell: [0.7, 1, 0.9, 0.8] });
  // 半分から、フィドルが低いところで歌う
  s.play("fiddle", second, { from: 20, gain: 0.5, pan: 0.05, wet: 0.35, power: 0.65, swell: [0.85, 1, 0.9] });
  s.play("fiddle", ["E4 _ _ _ _ _ ~G4 _ _", "F#4 _ _ _ _ _ ~A4 _ _", "B4 _ _ _ _ _ ~G4 _ _", "F#4 _ _ _ _ _ - - -", "G4 _ _ _ _ _ ~E4 _ _", "E4 _ _ _ _ _ ~G4 _ _", "F#4 _ _ _ _ _ ~A4 _ _", "B4 _ _ ~A4 _ _ ~G4 _ _"], { from: 36, gain: 0.2, pan: 0.25, wet: 0.45, power: 0.5, legato: 1 });
  s.play("fiddle", second, { from: 44, gain: 0.44, pan: -0.1, wet: 0.35, power: 0.7 });
  s.play("whistle", second, { from: 44, gain: 0.13, pan: 0.25, wet: 0.45, power: 0.7, shift: 12 });
  for (const from of [20, 44]) s.play("guitar", comp(b, "B3", 3, ["- - x, - - x, - - x,", "- - x, - - x, x, - x,"]), { from, gain: 0.11, pan: 0.35, wide: 0.3, wet: 0.2, strum: 0.01, legato: 0.8 });
  // 息をひそめるところ。低い笛と、のびる弦だけが残る
  s.play("lowwhistle", ["B4 _ _ ~E5 _ _ _ _ ~F#5", "~G5 _ _ ~F#5 _ _ ~E5 _ _", "G4 _ _ ~C5 _ _ _ _ ~D5", "~E5 _ _ ~D5 _ _ ~B4 _ _", "A4 _ _ ~E5 _ _ _ _ ~D5", "~C5 _ _ ~B4 _ _ ~A4 _ _", "B4 _ _ _ _ _ ~E5 _ _", "~D#5 _ _ _ _ _ - - -"], { from: 28, gain: 0.27, pan: 0.05, wet: 0.65, power: 0.65, legato: 1, swell: [0.8, 1, 0.9, 1.1, 0.8] });
  s.play("cello", ["E2+B2", "E2+B2", "C2+G2", "C2+G2", "A2+E3", "A2+E3", "B2+F#3", "B2+F#3"], { from: 28, gain: 0.24, wide: 0.5, wet: 0.5, legato: 1.05, power: 0.5, swell: [0.6, 1] });
  s.play("tremolo", comp(calm, "E4", 3, "x"), { from: 28, gain: 0.2, both: 0.6, wet: 0.6, legato: 1.03, power: 0.45, swell: [0.4, 0.7, 1] });
  s.play("harp", ["-", "- - - - - - E5, B5, -", "-", "- - - - - - G5, E5, -", "-", "- - - - - - E5, C5, -", "-", "- - - F#5, D#5, B4, A4, - -"], { from: 28, gain: 0.26, pan: -0.35, wet: 0.65, legato: 3 });
  s.beatOn("heart", repeat(["o . - - - - - - -"], 8), { from: 28, gain: 0.36, wet: 0.05, swell: [0.6, 1.1] });
  s.play("harp", ["B3! - E4 - - F#4 G4 F#4 E4", "F#4! - D4 - - - A3 - -", "B3! - E4 - - F#4 G4 - -", "E3+B3+E4! - - - - - - - -"], { from: 52, gain: 0.44, pan: -0.15, wet: 0.45, legato: 1.6, swell: [1, 0.7] });
  const step = ["o - . . - . o - .", "o - . - . . . - o"];
  s.beatOn("bodhran", [...rest(4), ...repeat(step, 12), ...rest(8), ...repeat(step, 9), "o - - - - - - - -", "-"], { gain: 0.34, pan: 0.05, wet: 0.18, swell: [0.8, 1, 1, 1] });
  s.beatOn("edge", [...rest(12), ...repeat(["- - . - - . - - o", "- . - - - . - . ."], 8), ...rest(8), ...repeat(["- - . - - . - - o", "- . - - - . - . ."], 8), ...rest(4)], { gain: 0.2, pan: -0.25, wet: 0.2 });
  s.beatOn("bones", [...rest(4), ...repeat(["- - - . - - - - -", "- - - . - - o - ."], 12), ...rest(8), ...repeat(["- - - . - - - - -", "- - - . - - o - ."], 8), ...rest(4)], { gain: 0.16, pan: 0.45, wet: 0.35 });
  return s.mixer.finish({ room: 0.82, damp: 0.35, air: 0.45 });
};

/** 探しているとき。鬼の側から見た曲で、バグパイプの行進が、霧の向こうから近づいてくる */
const seek = () => {
  const s = new Song(FORMS.seek);
  const a = harmony("Em | D | Em | D | Em | A | Bm | Em");
  const climax = harmony("C | D | Em | Em/D | C | D | Bm | Em");
  const tune = ["B4 _ ^E5! _ _ _ F#5 G5", "^F#5 _ _ E5 D5 _ ^B4 _", "B4 _ ^E5! _ _ _ G5 A5", "^A5 _ _ F#5 D5 _ F#5 _", "^G5! _ _ F#5 E5 _ ^B4 _", "^C#5 _ E5 _ A4 _ _ _", "B4 _ ^D5! _ F#5 _ ^E5 D5", "^E5 _ _ _ _ _ - -"];
  const top = ["E5! _ _ _ G5 _ F#5 E5", "F#5! _ _ _ A5 _ G5 F#5", "G5! _ _ F#5 E5 _ B5 _", "B5! _ A5 _ G5 _ F#5 _", "E5! _ G5 _ C6 _ B5 G5", "A5! _ _ _ F#5 _ D5 _", "F#5! _ _ E5 D5 _ F#5 _", "E5! _ _ _ _ _ _ _"];
  // 鳴り続ける管。遠くから近づき、また遠ざかる
  s.play("drone", [...repeat(["E2+B2+E3"], 28), ...repeat(["E2+E3"], 8), ...repeat(["E2+B2+E3"], 4)], { gain: 0.2, wide: 0.7, wet: 0.35, legato: 1.1, power: 0.7, swell: [0.5, 0.8, 0.8, 0.9, 1, 0.8, 0.5] });
  s.play("lowwhistle", ["- - - - B4 _ ~E5 _", "~E5 _ _ _ _ _ ~D5 _", "~B4 _ _ _ - - - -", "- - - - A4 _ ~B4 _"], { gain: 0.24, pan: 0.2, wet: 0.7, power: 0.6, legato: 1 });
  s.play("pipes", tune, { from: 4, gain: 0.19, pan: 0.1, wet: 0.6, legato: 1, swell: [0.6, 1] });
  // 足音のところは、フィドルとチェロが低く受け継ぐ
  s.play("fiddle", tune, { from: 12, gain: 0.34, pan: -0.1, wet: 0.4, power: 0.7, shift: -12, legato: 1, swell: [0.8, 1.1] });
  s.play("cello", tune, { from: 12, gain: 0.24, pan: 0.15, wet: 0.4, power: 0.6, shift: -12, legato: 1, swell: [0.7, 1.1] });
  s.play("harp", line(a, "E3", ["a, c, b, d, c, e, d, b,", "a, c, d, e, d, c, b, c,"]), { from: 12, gain: 0.26, pan: 0.35, wet: 0.45, legato: 2 });
  s.play("pipes", tune, { from: 20, gain: 0.25, pan: 0.1, wet: 0.4, legato: 1 });
  s.play("fiddle", tune, { from: 20, gain: 0.36, both: 0.4, wet: 0.35, power: 0.75, legato: 1 });
  s.play("strings", ["G4", "F#4", "G4 B4", "A4 F#4", "B4 G4", "A4 E4", "F#4 D4", "E4 G4"], { from: 20, gain: 0.2, both: 0.6, wet: 0.45, legato: 1.03, power: 0.6, swell: [0.7, 1.1] });
  s.play("strings", top, { from: 28, gain: 0.42, both: 0.45, wet: 0.45, legato: 1.02, swell: [0.95, 1.1, 1, 1.1, 0.9] });
  s.play("pipes", top, { from: 28, gain: 0.2, pan: 0.05, wet: 0.4, legato: 1 });
  s.play("whistle", top, { from: 28, gain: 0.12, pan: 0.3, wet: 0.5, power: 0.8, shift: 12, legato: 1 });
  s.play("choir", [...comp(a, "D4", 3, "x"), ...comp(climax, "E4", 3, "x")], { from: 20, gain: 0.2, wide: 1, wet: 0.55, legato: 1.03, power: 0.7, swell: [0.4, 0.8, 1.1, 1] });
  s.play("pipes", ["B4 _ ^E5 _ _ _ F#5 G5", "^F#5 _ _ E5 D5 _ ^B4 _", "- - - - A4 _ ^B4 _", "~B4 _ _ _ _ _ - -"], { from: 36, gain: 0.16, pan: 0.2, wet: 0.7, legato: 1, swell: [1, 0.5] });
  s.play("spiccato", line([...a, ...a, ...climax], "E2", ["1! - - 1, 1 - - 1,", "1! - - 1, 1 - 1, 1,"]), { from: 12, gain: 0.34, both: 0.3, wet: 0.2, swell: [0.5, 0.8, 1, 1.1] });
  s.play("bass", line([...a, ...a, ...climax], "E2", "1! _ _ _ 1 _ _ -"), { from: 12, gain: 0.45, wet: 0.1, swell: [0.7, 1] });
  s.beatOn("odaiko", [...rest(2), "- - - - - - - o", "-", ...repeat(["o - - - - - - -", "- - - - - - . o"], 4), ...repeat(["o - - - o - - -", "o - - - o - . o"], 4), ...repeat(["x - - - o - - -", "x - - - o - o ."], 4), ...repeat(["x - - o x - o -", "x - - o x - o o"], 4), "x - - - - - - -", "- - - - - - . o", "o - - - - - - -", "-"], { gain: 0.3, wet: 0.4 });
  s.beatOn("bodhran", [...repeat(["o - . . o - . - o - . . o . . o"], 8), ...repeat(["x - . o o - . . x - . o o . o ."], 16)], { from: 12, gain: 0.3, pan: -0.15, wet: 0.2, swell: [0.6, 0.9, 1, 1] });
  // 行進の小太鼓。だんだん細かく打つ
  s.beatOn("snare", [...repeat(["o - - . o - . . o - - . o . o .", "o - - . o - . . o . . . oooo"], 4), ...repeat(["x - . . o - . . x - . . o . o o", "x - . . o - . . x . o . xoxo"], 4)], { from: 20, gain: 0.23, pan: 0.1, wet: 0.3, swell: [0.6, 1, 1.1] });
  s.beatOn("cymbal", ["o", ...rest(7), "x", ...rest(7), "o"], { from: 20, gain: 0.09, pan: -0.2, wet: 0.4 });
  return s.mixer.finish({ room: 0.89, damp: 0.3, air: 0.4 });
};

/** 追いかけ。速いリールを 3 曲つなぐ。starts のどこから始めても、出だしになる */
const chase = () => {
  const s = new Song({ ...FORMS.chase, swing: 0.05, loose: 0.7 });
  const a = harmony("Em | Em | D | D | Em | G | C D | Bm Em");
  const b = harmony("Em | Em | D | D | C | D | Em D | Bm Em");
  const c = harmony("Am | Am | G | G | Am | C | G | Em Am");
  const turn = harmony("Am | Am | G | G | Am | C | G | G F#7");
  const d = harmony("Bm | Bm | A | A | G | D | Em | A Bm");
  // 終わりは、1 曲めの始まりへ戻る和音にする
  const back = harmony("Bm | Bm | A | A | G | D | Em | B7");
  const first = ["B4 E5! E5 F#5 G5 F#5 E5 D5", "B4 E5! ^E5 F#5 G5 E5 B4 D5", "A4 D5! D5 E5 F#5 E5 D5 A4", "F#5 A5! ^A5 F#5 E5 D5 B4 A4", "B4 E5! E5 F#5 G5 F#5 E5 F#5", "G5 B5! ^B5 A5 G5 F#5 E5 D5", "E5 G5 ^G5 E5 F#5! A5 ^A5 F#5", "D5 B4 ^D5 F#5 E5! _ ^E5 _"];
  const high = ["E5 B5! ^B5 A5 B5 G5 E5 G5", "B5! A5 G5 F#5 G5 E5 B4 E5", "D5 A5! ^A5 G5 A5 F#5 D5 F#5", "A5! G5 F#5 E5 F#5 D5 A4 D5", "C5 E5 G5! E5 ^G5 E5 C5 E5", "D5 F#5 A5! F#5 ^A5 F#5 D5 F#5", "G5! B5 A5 G5 F#5! A5 G5 F#5", "D5 B4 ^D5 F#5 E5! _ ^E5 _"];
  const low = ["A4 ^A4 E4 A4 B4! A4 G4 A4", "C5 A4 B4 G4 A4! G4 E4 G4", "G4 ^G4 D4 G4 B4! G4 D5 B4", "A4 B4 G4 E4 D4! E4 G4 B4", "A4 ^A4 E4 A4 B4! C5 D5 B4", "E5! D5 C5 B4 C5 G4 E4 G4", "B4 D5 G5! D5 B4 G4 A4 B4", "G4 B4 E4 G4 A4! _ ^A4 _"];
  const third = ["F#4 B4! B4 C#5 D5 C#5 B4 F#4", "D5 F#5! ^F#5 E5 D5 C#5 B4 C#5", "E4 A4! A4 B4 C#5 B4 A4 E4", "C#5 E5! ^E5 D5 C#5 B4 A4 C#5", "D5 G5! ^G5 F#5 G5 D5 B4 D5", "F#5 A5! ^A5 G5 F#5 D5 A4 D5", "E5 G5 ^G5 E5 B4 E5 G5 B5", "A5 F#5 E5 C#5 B4! _ ^B4 _"];
  const reels = [...first, ...first, ...high, ...high, ...low, ...low.slice(0, 7), "G4 B4 D5 B4 C#5! F#5 ^F#5 _", ...third, ...third.slice(0, 7), "A5 F#5 D#5 F#5 B4! _ ^B4 _"];
  const all = [...a, ...a, ...b, ...b, ...c, ...turn, ...d, ...back];
  s.play("fiddle", reels, { gain: 0.74, both: 0.3, wet: 0.2, power: 0.8, legato: 0.92, swell: [0.95, 1, 1, 1, 0.95, 1, 1, 1.1] });
  s.play("bouzouki", reels, { gain: 0.2, pan: -0.35, wet: 0.15, power: 0.8, legato: 0.9 });
  s.play("whistle", [...first, ...high, ...high], { from: 8, gain: 0.16, pan: 0.25, wet: 0.3, power: 0.8, shift: 12, legato: 0.95 });
  s.play("whistle", [...low.slice(0, 7), "G4 B4 D5 B4 C#5! F#5 ^F#5 _"], { from: 40, gain: 0.18, pan: 0.25, wet: 0.3, power: 0.8, shift: 12, legato: 0.95 });
  s.play("whistle", [...third.slice(0, 7), "A5 F#5 D#5 F#5 B4! _ ^B4 _"], { from: 56, gain: 0.17, pan: 0.25, wet: 0.3, power: 0.85, shift: 12, legato: 0.95 });
  // 2 曲めは、低い弦も同じ旋律をなぞって重くする
  s.play("cello", [...low, ...low.slice(0, 7), "G4 B4 D5 B4 C#5! F#5 ^F#5 _"], { from: 32, gain: 0.44, pan: 0.15, wet: 0.2, power: 0.8, shift: -12, legato: 0.85 });
  // 駆け回る旋律の上に、主題を長くのばして重ねる
  const long = ["B4 _ _ _ E5 _ _ _", "_ _ _ _ F#5 _ G5 _", "F#5 _ _ _ _ _ E5 _", "D5 _ _ _ A4 _ _ _", "B4 _ _ _ E5 _ _ _", "G5 _ _ _ B5 _ _ _", "G5 _ _ _ F#5 _ _ _", "D5 _ F#5 _ E5 _ _ _"];
  s.play("pipes", long, { from: 8, gain: 0.2, pan: 0.05, wet: 0.35, legato: 1 });
  s.play("strings", long, { from: 8, gain: 0.34, both: 0.55, wet: 0.35, legato: 1.02, shift: -12 });
  const wide = ["B4 _ _ _ _ _ _ _", "G5 _ _ _ E5 _ _ _", "F#5 _ _ _ _ _ _ _", "A5 _ _ _ F#5 _ _ _", "G5 _ _ _ _ _ E5 _", "F#5 _ _ _ _ _ A5 _", "B5 _ _ _ A5 _ _ _", "F#5 _ _ _ E5 _ _ _"];
  s.play("strings", [...wide, ...wide], { from: 16, gain: 0.4, both: 0.5, wet: 0.35, legato: 1.02, swell: [0.8, 1, 0.95, 1.1] });
  s.play("pipes", wide, { from: 24, gain: 0.18, pan: 0.05, wet: 0.35, legato: 1 });
  s.play("pipes", ["F#5 _ _ _ B5 _ _ _", "_ _ _ _ A5 _ F#5 _", "E5 _ _ _ _ _ C#5 _", "E5 _ _ _ A5 _ _ _", "B5 _ _ _ G5 _ _ _", "A5 _ _ _ F#5 _ _ _", "G5 _ _ _ E5 _ _ _", "D#5 _ _ _ F#5 _ _ _"], { from: 56, gain: 0.2, pan: 0.05, wet: 0.35, legato: 1 });
  s.play("strings", ["F#4", "B4", "A4", "E4", "G4", "A4", "G4", "E4 F#4", "F#4 D5", "B4", "A4", "C#5", "B4", "A4", "G4 B4", "B4"], { from: 48, gain: 0.36, both: 0.55, wet: 0.35, legato: 1.02, swell: [0.8, 1.2] });
  s.play("drone", repeat(["A2+E3"], 8), { from: 32, gain: 0.16, wide: 0.6, wet: 0.25, legato: 1.1, power: 0.8 });
  s.play("guitar", comp(all, "B3", 4, ["x! - x, x - x, x -", "x! - x, x - x, x x,"], "x! - x, x x! - x, x,"), { gain: 0.095, pan: 0.3, wide: 0.25, wet: 0.12, strum: 0.007, legato: 0.75, power: 0.8 });
  s.play("bass", line(all, "E2", ["1! _ - 1, 5 _ - 5,", "1! _ - 1, 5 _ 1, 5,"], "1! _ - 1, 1! _ - 1,"), { gain: 0.5, wet: 0.05, legato: 0.85 });
  const beat = ["x . . o . . x . o . . x . . o .", "x . . o . . x . o . x . o . o o"];
  s.beatOn("bodhran", [...repeat(beat, 31), "x . . o . . x . o . . x . . o .", "x o . x o . x o x o x o xxxx"], { gain: 0.28, pan: -0.1, wet: 0.14 });
  s.beatOn("edge", repeat(["- - o - - - o - - - o - - . o .", "- - o - - - o - - . o - o - - ."], 32), { gain: 0.2, pan: 0.2, wet: 0.14 });
  s.beatOn("stomp", repeat(["x - - - x - - -"], 64), { gain: 0.36, wet: 0.08 });
  s.beatOn("taiko", [...rest(32), ...repeat(["x - - x - - x -", "x - - x - o x o"], 7), "x - - x - - x -", "x o x o x x x x", ...repeat(["x - - - x - - -", "x - - - x - o o"], 8)], { gain: 0.24, wet: 0.25 });
  s.beatOn("tambourine", [...rest(8), ...repeat(["- - o - - - o -"], 24), ...rest(8), ...repeat(["- - o - - - o -"], 8), ...repeat([". . o . . . o ."], 16)], { gain: 0.23, pan: 0.35, wet: 0.15 });
  s.beatOn("bones", [...rest(32), ...repeat(["- . o . - . o . - . o . - o . o"], 16), ...rest(8), ...repeat(["- . o . - . o . - . o . - o . o"], 8)], { gain: 0.18, pan: -0.45, wet: 0.2 });
  s.beatOn("odaiko", Array.from({ length: FORMS.chase.bars }, (_, i) => (i % 16 === 0 ? "x" : i % 8 === 0 ? "o" : "-")), { gain: 0.3, wet: 0.3 });
  s.beatOn("cymbal", Array.from({ length: FORMS.chase.bars }, (_, i) => (i % 16 === 0 ? "x" : i % 8 === 0 ? "o" : "-")), { gain: 0.09, pan: -0.25, wet: 0.3 });
  return s.mixer.finish({ room: 0.74, drive: 1.25, air: 0.35 });
};

/** 残り 1 分。ジグ (8 分の 6 拍子) が、だんだん速くなる。ちょうど 60 秒 */
const last = () => {
  const s = new Song({ ...FORMS.last, pulses: 2, lilt: 0.03, loose: 0.6 });
  const a = harmony("Em | D | Em | Bm | Em | C | D | Em");
  const b = harmony("Em | D | C | Bm | Em | D | C D | Em");
  const first = ["B4 E5! F#5 G5 F#5 E5", "F#5! E5 D5 A4 _ D5", "B4 E5! F#5 G5 _ A5", "^B5! A5 F#5 D5 _ F#5", "B4 E5! F#5 G5 F#5 E5", "^G5! E5 C5 E5 _ G5", "^A5! G5 F#5 E5 F#5 D5", "^E5! _ E5 E5 _ D5"];
  const second = ["E5 G5! B5 ^B5 A5 G5", "A5! F#5 D5 ^D5 E5 F#5", "G5! E5 C5 ^C5 D5 E5", "F#5! D5 B4 ^B4 _ D5", "E5 G5! B5 ^E6 _ B5", "^A5! B5 A5 F#5 _ D5", "G5! F#5 E5 F#5 E5 D5", "^E5! _ E5 E5 _ D5"];
  const tune = [...first, ...first, ...second, ...second];
  const chords = [...a, ...a, ...b, ...b];
  // 後ろの半分は 1 音高くして、最後の小節は 1 打で止める
  for (const [from, shift] of [[0, 0], [32, 2]] as const) {
    const cut = (list: string[], stop: string) => (from ? [...list.slice(0, 31), stop] : list);
    s.play("bouzouki", cut(tune, "E5! - - - - -"), { from, shift, gain: from ? 0.26 : 0.42, pan: -0.2, wet: 0.2, power: 0.8, legato: 0.9 });
    s.play("fiddle", cut([...(from ? first : rest(8)), ...tune.slice(8)], "E5! - - - - -"), { from, shift, gain: 0.64, both: 0.25, wet: 0.22, power: 0.8, legato: 0.92, swell: [0.8, 0.9, 1, 1.05] });
    s.play("whistle", cut([...(from ? [...first, ...first] : rest(16)), ...second, ...second], "E5! - - - - -"), { from, shift: shift + 12, gain: from ? 0.17 : 0.14, pan: 0.25, wet: 0.3, power: 0.8, legato: 0.95 });
    s.play("guitar", cut(comp(chords, "B3", 4, ["x! - x, x - x,", "x! - x, x x, x,"], "x! - x, x! - x,"), "E3+B3+E4! - - - - -"), { from, shift, gain: 0.1, pan: 0.3, wide: 0.25, wet: 0.12, strum: 0.007, legato: 0.8, power: 0.8, swell: from ? [1, 1.1] : [0.5, 0.8, 1, 1] });
    s.play("bass", cut(line(chords, "E2", ["1! - 1, 5 - 1,", "1! - 5, 1 - 5,"], "1! - 1, 1! - 1,"), "E2! - - - - -"), { from, shift, gain: 0.52, wet: 0.06, legato: 0.85 });
    s.play("strings", cut(comp(chords, "G4", 3, "x", "x x"), "-"), { from, shift, gain: from ? 0.24 : 0.16, wide: 0.9, wet: 0.4, legato: 1.03, power: 0.6, swell: from ? [0.9, 1.2] : [0.3, 0.6, 1, 1] });
    s.play("spiccato", cut(line(chords, "E3", "a! b, c, a b, c,", "a! b, c, a! b, c,"), "-"), { from, shift, gain: from ? 0.3 : 0.2, both: 0.55, wet: 0.18, swell: from ? [0.9, 1.1] : [0.3, 0.6, 1, 1] });
    s.beatOn("bodhran", cut([...repeat(["o - . . - . o - . . . .", "o - . . - . o . . o . ."], 8), ...repeat(["x - . o . . x - . o . .", "x - . o . . x . o x . o"], 8)], "x - - - - - - - - - - -"), { from, gain: 0.31, pan: -0.05, wet: 0.16 });
  }
  // 主題を長くのばした声が重なっていく
  const call = ["B4 _ _ E5 _ _", "F#5 _ _ _ _ _", "G5 _ _ _ _ _", "F#5 _ _ D5 _ _", "B4 _ _ E5 _ _", "G5 _ _ _ _ _", "A5 _ _ F#5 _ _", "E5 _ _ _ _ _"];
  s.play("pipes", [...call, ...call], { from: 32, shift: 2, gain: 0.19, pan: 0.05, wet: 0.35, legato: 1 });
  const rise = ["B5 _ _ G5 _ _", "A5 _ _ F#5 _ _", "G5 _ _ E5 _ _", "F#5 _ _ D5 _ _", "B5 _ _ E6 _ _", "D6 _ _ A5 _ _", "G5 _ _ F#5 _ _", "E5 _ _ _ _ _"];
  s.play("strings", [...rise, ...rise.slice(0, 7), "E5! - - - - -"], { from: 48, shift: 2, gain: 0.42, both: 0.5, wet: 0.35, legato: 1.02 });
  s.play("pipes", [...rise, ...rise.slice(0, 7), "E5! - - - - -"], { from: 48, shift: -10, gain: 0.2, pan: 0.05, wet: 0.35, legato: 1 });
  s.beatOn("edge", [...repeat(["- - - - - . - - - - . ."], 15), "- - . o o o o o o x x x", ...repeat(["- - o - - o - - o - . o"], 15), "o . o o . o o o o x x x", ...repeat(["- - o - - o - - o - . o"], 31), "-"], { gain: 0.21, pan: 0.25, wet: 0.16 });
  s.beatOn("stomp", [...rest(8), ...repeat(["x - - x - -"], 55), "x - - - - -"], { gain: 0.38, wet: 0.08, swell: [0.6, 1, 1, 1.1] });
  s.beatOn("taiko", [...rest(14), "- - - o - o", "o o o x x x", ...repeat(["x - - - - o", "x - - x - o"], 8), ...repeat(["x - o x - -", "x - o x - o"], 8), ...repeat(["x - o x - o", "x - o x o o"], 7), "x o o x o o", "x - - - - -"], { gain: 0.24, wet: 0.28 });
  s.beatOn("tambourine", [...rest(16), ...repeat(["- . o - . o"], 47), "-"], { gain: 0.24, pan: 0.35, wet: 0.15, swell: [0.7, 1] });
  s.beatOn("snare", [...repeat(["- - . o - ."], 14), "- . . o . o", "-"], { from: 48, gain: 0.17, pan: 0.05, wet: 0.2 });
  s.beatOn("odaiko", Array.from({ length: 64 }, (_, i) => (i % 16 === 0 || i === 63 ? "x" : i % 8 === 0 ? "o" : "-")), { gain: 0.32, wet: 0.35 });
  s.beatOn("cymbal", Array.from({ length: 64 }, (_, i) => (i > 0 && i % 16 === 0 ? "x" : i > 16 && i % 8 === 0 ? "o" : "-")), { gain: 0.1, pan: -0.2, wet: 0.35 });
  // 8 小節ごとの鐘
  s.play("bell", Array.from({ length: 64 }, (_, i) => (i % 8 ? "-" : i < 32 ? "E4+B4 _ _ _ _ _" : "F#4+C#5 _ _ _ _ _")), { gain: 0.16, pan: 0.3, wet: 0.6, legato: 3 });
  return s.mixer.finish({ room: 0.78, drive: 1.2, air: 0.4 });
};

/** 終わったあと。アコーディオンと手拍子のポルカ。1 小節に、ポルカの 2 小節が入る */
const after = () => {
  const s = new Song({ ...FORMS.after, swing: 0.06, loose: 0.8 });
  const a = harmony("D | G A | D | A7 D");
  const b = harmony("D | G | D | A7 D");
  const c = harmony("G | C D | G | D7 G | Em | D | C | G A7");
  const all = [...a, ...a, ...b, ...b, ...a, ...a, ...c, ...a, ...a];
  const first = ["A4 D5! _ E5 F#5! E5 D5 A4", "B4! D5 G5 F#5 E5! _ C#5 E5", "A4 D5! _ E5 F#5! A5 ^A5 F#5", "G5! E5 C#5 E5 D5! _ ^D5 _"];
  const second = ["F#5! A5 ^A5 F#5 A5! F#5 D5 F#5", "G5! B5 ^B5 G5 B5! G5 D5 G5", "F#5! A5 ^A5 B5 A5! F#5 D5 F#5", "E5! G5 F#5 E5 D5! _ ^D5 _"];
  const third = ["D5 G5! _ A5 B5! A5 G5 D5", "E5! G5 C6 B5 A5! _ F#5 A5", "D5 G5! _ A5 B5! D6 ^D6 B5", "C6! A5 F#5 A5 G5! _ ^G5 _", "B5! G5 E5 G5 B5! _ G5 _", "A5! F#5 D5 F#5 A5! _ F#5 _", "G5! E5 C5 E5 G5! A5 B5 C6", "B5! A5 G5 _ C#5! E5 ^A5 _"];
  const tune = [...first, ...first, ...second, ...second, ...first, ...first, ...third, ...first, ...first];
  s.play("accordion", tune, { gain: 0.34, pan: -0.1, wet: 0.22, power: 0.8, legato: 0.88, swell: [1, 0.85, 0.75, 0.9, 1] });
  s.play("accordion", comp(all, "D4", 3, "- x - x - x - x,", "- x - x - x - x,"), { gain: 0.1, pan: -0.3, wide: 0.3, wet: 0.2, power: 0.6, legato: 0.6 });
  s.play("whistle", [...second, ...second], { from: 8, gain: 0.16, pan: 0.25, wet: 0.3, power: 0.8, shift: 12 });
  s.play("fiddle", [...first, ...first, ...third, ...first, ...first], { from: 16, gain: 0.5, both: 0.25, wet: 0.22, power: 0.75, legato: 0.92, swell: [0.95, 1.05] });
  s.play("whistle", [...third, ...first, ...first], { from: 24, gain: 0.14, pan: 0.3, wet: 0.3, power: 0.8, shift: 12 });
  s.play("bouzouki", [...first, ...first], { from: 32, gain: 0.26, pan: 0.35, wet: 0.18, power: 0.8 });
  // 主題を長くのばした返事
  s.play("lowwhistle", ["F#4 _ _ _ A4 _ _ _", "B4 _ _ _ C#5 _ _ _", "D5 _ _ _ A4 _ _ _", "G4 _ E4 _ F#4 _ _ _", "F#4 _ _ _ A4 _ _ _", "B4 _ _ _ C#5 _ _ _", "D5 _ _ _ F#5 _ _ _", "E5 _ C#5 _ D5 _ _ _"], { from: 16, gain: 0.17, pan: 0.1, wet: 0.4, power: 0.7, legato: 1 });
  s.play("strings", ["B4", "C5 A4", "B4 D5", "C5 B4", "G4 B4", "A4 F#4", "E4 G4", "B4 C#5", "F#4 A4", "B4 C#5", "D5 A4", "G4 F#4", "F#4 A4", "B4 C#5", "D5 F#5", "E5 D5"], { from: 24, gain: 0.28, both: 0.55, wet: 0.4, legato: 1.02, power: 0.6, swell: [0.7, 1, 1.1] });
  s.play("harp", line(all.slice(8), "D4", "a, c, b, d, c, e, d, b,", "a, c, d, c, a, c, d, c,"), { from: 8, gain: 0.17, pan: 0.45, wet: 0.35, legato: 1.8 });
  s.play("guitar", comp(all, "D4", 4, ["- x, - x - x, - x,", "- x, - x - x, x, x,"], "- x, - x - x, - x,"), { gain: 0.11, pan: 0.3, wide: 0.25, wet: 0.14, strum: 0.008, legato: 0.7, power: 0.8 });
  s.play("bass", line(all, "D2", "1! _ 5 _ 1! _ 5, _", "1! _ 5, _ 1! _ 5, _"), { gain: 0.5, wet: 0.06, legato: 0.8 });
  s.beatOn("stomp", [...repeat(["x - o - x - o -"], 39), "x - o - x - x -"], { gain: 0.36, wet: 0.1 });
  s.beatOn("bodhran", [...rest(4), ...repeat(["o . . . o . o . o . . . o . o ."], 4), ...repeat(["x . . o o . o . x . . o o . o o"], 32)], { gain: 0.24, pan: -0.1, wet: 0.16 });
  s.beatOn("clap", [...rest(8), ...repeat(["- - x - - - x -"], 7), "- - x - - x x -", ...repeat(["- - x - - - x -"], 7), "- - x - x x x -", ...repeat(["- - x - - - x -"], 7), "- - x - - x x -", ...repeat(["- x - x - x - x"], 7), "- x - x x - x -"], { gain: 0.5, pan: 0.1, wet: 0.28 });
  s.beatOn("tambourine", [...rest(16), ...repeat(["- o - o - o - o"], 24)], { gain: 0.21, pan: 0.35, wet: 0.15 });
  s.beatOn("bones", [...rest(8), ...repeat(["- . o . - . o . - . o . - o . o"], 8), ...rest(8), ...repeat(["- . o . - . o . - . o . - o . o"], 16)], { gain: 0.12, pan: -0.45, wet: 0.2 });
  s.beatOn("odaiko", Array.from({ length: FORMS.after.bars }, (_, i) => (i % 8 === 0 && i ? "x" : "-")), { gain: 0.24, wet: 0.3 });
  s.beatOn("cymbal", Array.from({ length: FORMS.after.bars }, (_, i) => (i === 16 || i === 32 ? "x" : i === 24 ? "o" : "-")), { gain: 0.08, pan: -0.25, wet: 0.35 });
  return s.mixer.finish({ room: 0.76, drive: 1.1, air: 0.35 });
};

export const CELTIC: Record<Tune, () => Sides> = { wait, hide, seek, chase, last, after };
