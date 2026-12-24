// 電子音の版の BGM の楽譜。シンセサイザーとドラムマシンで、どれも現代のダンス音楽の形を借りている
import type { Tune } from "../data.ts";
import { crackle, wind } from "./electric.ts";
import { comp, type Harmony, harmony, line } from "./harmony.ts";
import { VERSIONS } from "./list.ts";
import { repeat, rest, Song } from "./song.ts";
import type { Sides } from "./synth.ts";

const FORMS = VERSIONS.electronic.tunes;
/** 後ろで長くのばす和音。旋律と半音でぶつかるので、13 度の和音から 7 度を抜く */
const plain = (list: Harmony): Harmony => list.map((bar) => bar.map((chord) => (chord.kind.length > 5 ? { ...chord, kind: chord.kind.filter((v) => v !== 10) } : chord)));

/*
 * 和風の版と同じ主題 (4 度上がってから、音階を上がって戻る) を、ハ長調 (ソ ド… レ ミ | レ… ド ソ) とイ短調 (ミ ラ… シ ド | シ… ラ ミ) に移して使う。
 * 角笛のドとソによくなじみ、いちばん低い音がスマホのイヤホンでも聞こえる高さに収まる
 */

/** 始まる前。電気ピアノとレコードの雑音の、ゆるやかなローファイ */
const wait = () => {
  const s = new Song({ ...FORMS.wait, swing: 0.2, grid: 0.25 });
  const a = harmony("C69 | Am9 | Dm9 | G13 | Em7 | Am7 | Dm9 G13 | Cmaj9");
  const c = harmony("Fmaj9 | Fm6 | Em7 | A7b9 | Dm7 | Fm6 | Cmaj9 | G13");
  const all = [...a, ...a, ...c, ...a];
  const tune = ["G4 _ C5! _ _ _ D5 E5", "D5 _ _ C5 G4 _ _ _", "A4 _ C5! _ _ _ D5 E5", "G5 _ _ E5 B4 _ _ _", "D5 _ _ B4 G4 _ B4 D5", "E5! _ _ D5 C5 _ B4 _", "A4 _ C5 _ B4 _ A4 _", "G4 _ _ _ _ _ - -"];
  const kick = ["x - - - - - - o - - x - - - - -", "x - - - - - - - - o x - - . - -"];
  s.pump(repeat(kick, 12), { from: 8, back: 0.5 });
  s.play("epiano", comp(all, "D4", 4, ["x _ _ _ _ _ x, _", "x _ _ x, _ _ _ _"], "x _ _ _ x _ _ x,"), { gain: 0.3, pan: -0.1, wide: 0.5, wet: 0.3, power: 0.6, legato: 1.1, duck: 0.25, swell: [0.9, 1, 0.9, 1] });
  // はじめはガラスの音、次は電気ピアノ、寄り道では丸い笛が歌う
  s.play("glass", tune, { gain: 0.24, pan: 0.15, wet: 0.5, power: 0.65, legato: 1.3, echo: [0.75, 0.32, 3] });
  s.play("epiano", tune, { from: 8, gain: 0.34, pan: 0.1, wet: 0.3, power: 0.85, legato: 1.1, echo: [0.75, 0.22, 2] });
  s.play("glass", ["-", "- - - - E6, _ D6, _", "-", "- - - - D6, _ B5, _", "-", "- - - - G5, _ B5, _", "-", "- - G5, B5, D6, _ - -"], { from: 8, gain: 0.13, pan: 0.45, wet: 0.6, echo: [0.75, 0.4, 3] });
  s.play("soft", ["C5 _ _ _ E5 _ ~G5 _", "F5 _ _ ~D5 C5 _ ~G#4 _", "B4 _ _ _ D5 _ ~G5 _", "E5 _ _ ~C#5 Bb4 _ _ _", "A4 _ _ _ D5 _ ~F5 _", "G#5 _ _ ~F5 D5 _ ~C5 _", "B4 _ _ _ ~G4 _ ~E4 _", "D5 _ _ _ _ _ - -"], { from: 16, gain: 0.17, pan: 0.1, wet: 0.45, power: 0.75, legato: 1, echo: [0.75, 0.25, 3], swell: [0.8, 1, 0.95, 1.1, 0.8] });
  s.play("blip", line(c, "G4", ["a, - c, - b, - d, - c, - b, - a, - c, -", "d, - c, - b, - c, - a, - b, - c, - - -"]), { from: 16, gain: 0.2, pan: -0.4, wet: 0.45, power: 0.4, duck: 0.3 });
  s.play("soft", tune, { from: 24, gain: 0.17, pan: 0.1, wet: 0.4, power: 0.8, swell: [1, 1.05, 0.8] });
  s.play("glass", tune, { from: 24, gain: 0.13, pan: 0.3, wet: 0.55, power: 0.5, shift: 12, legato: 1.2 });
  s.play("epiano", ["-", "- - - - - - E5, G5,", "-", "- - - - - - D5, F5,", "-", "- - - - - - G5, E5,", "-", "- - - - G4, B4, D5, E5,"], { from: 24, gain: 0.2, pan: -0.35, wet: 0.45, power: 0.6, echo: [0.75, 0.4, 3] });
  s.play("glow", comp(plain(all), "G4", 3, "x", "x x"), { gain: 0.14, wide: 1, wet: 0.45, legato: 1.05, duck: 0.5, power: 0.55, swell: [0.5, 0.8, 1.1, 0.9] });
  const walk = ["1! _ _ _ _ _ - 1, - - 5 _ - - 5, -", "1! _ _ _ _ - - 1, - - 1 _ - 3, 5, -"];
  const deep = line(all, "F1", walk, "1! _ _ _ - - 1, - 1! _ _ _ - - - -");
  s.play("bass", deep, { gain: 0.42, wet: 0.06, swell: [0.75, 1, 1, 1] });
  s.play("sub", deep.slice(8), { from: 8, gain: 0.19, wet: 0, power: 0.75 });
  const beat = (n: number) => [...repeat(kick, n / 2 - 1), kick[0]!, "x - - - - - - o - - x - - o - o"];
  s.beatOn("kick9", [...beat(8), ...beat(8), ...beat(8)], { from: 8, gain: 0.34, wet: 0.05 });
  s.beatOn("snap", [...repeat(["- - - - x - - - - - - - x - - -", "- - - - x - - . - . - - x - - -"], 11), "- - - - x - - - - - - - x - - -", "- - - - x - - . - . - o x - . o"], { from: 8, gain: 0.15, pan: 0.05, wet: 0.22 });
  s.beatOn("rim", [...rest(4), ...repeat(["- - - - o - - - - - - - o - - -"], 4)], { gain: 0.24, pan: 0.2, wet: 0.35 });
  s.beatOn("hat", [...rest(4), ...repeat(["o - . - o - . . o - . - o . . -"], 28)], { gain: 0.2, pan: 0.3, wet: 0.1 });
  s.beatOn("shaker", repeat([". . o . . . o . . . o . . . o ."], 16), { from: 16, gain: 0.12, pan: -0.35 });
  const dust = crackle(s.time(32));
  for (const bar of [0, 8, 16, 24]) s.mixer.add(dust, s.time(bar * 4), 0.1, bar % 16 ? 0.3 : -0.3, 0.1);
  return s.mixer.finish({ room: 0.8, damp: 0.5, air: 0.15 });
};

/** 隠れているとき。短い音のやまびこと、忍び歩く低音。場面の入れ替わりと同じ長さで、1 曲がちょうど終わる */
const hide = () => {
  const s = new Song({ ...FORMS.hide, swing: 0.14, grid: 0.25, loose: 0.4 });
  const a = harmony("Am7 | Am9 | Fmaj7 | Fmaj7 | Dm7 | Dm9 | E7sus4 | E7b9");
  const calm = harmony("Am | Fm/Ab | Am | Fm/Ab | Dm7 | Bbmaj7 | E7sus4 | E7b9");
  const tune = [
    "E4! - - A4 - - - - - - B4, - C5 - - -", "B4! - - A4 - - E4 - - - - - - - G4, -", "E4! - - A4 - - - - - - C5, - E5 - - -", "D5! - - C5 - - A4 - - - - - - - - -",
    "F4! - - A4 - - - - - - D5, - E5 - - -", "F5! - - E5 - - C5 - - - - - A4, - - -", "B4! - - A4 - - E4 - - - D4, - E4 - - -", "G#4! - - B4 - - - - - - F4, - E4 - - -",
  ];
  const kick = ["x - - - - - - - - - o - - - - -", "x - - - - - - . - - x - - - - -"];
  s.pump([...rest(4), ...repeat(kick, 8), ...rest(8), ...repeat(kick, 8)], { back: 0.7 });
  const echo = [0.75, 0.42, 4] as const;
  s.play("blip", tune, { from: 4, gain: 0.52, pan: -0.15, wet: 0.3, power: 0.65, echo });
  s.play("blip", tune, { from: 12, gain: 0.52, pan: -0.15, wet: 0.3, power: 0.78, echo });
  s.play("blip", tune, { from: 28, gain: 0.48, pan: -0.15, wet: 0.3, power: 0.85, echo });
  s.play("blip", tune, { from: 36, gain: 0.5, pan: -0.15, wet: 0.4, power: 0.72, echo, swell: [1, 0.8, 0.5] });
  // 主題のすき間に、ガラスの音が返事をする
  const reply = ["-", "- - - - - - - - - - E6, - - - C6, -", "-", "- - - - - - - - - - C6, - A5, - - -", "-", "- - - - - - - - - - - - F6, - E6, -", "-", "- - - - - - - - - - B5, - G#5, - - -"];
  for (const from of [12, 28]) s.play("glass", reply, { from, gain: 0.15, pan: 0.4, wet: 0.55, legato: 3, echo: [0.5, 0.35, 3] });
  const step = ["1! _ _ - - - 1, - - - 1 _ - - - -", "1! _ _ - - - 1, - - - 5, _ - - 8, -"];
  s.play("sub", [...repeat(["A1 _ _ _ _ _ - -"], 4), ...line(a, "E1", step), ...line(a, "E1", step), ...line(calm, "E1", "1 _ _ _ _ _ - -"), ...line(a, "E1", step), ...line(a.slice(0, 6), "E1", step), "E1! _ _ _ _ _ - -", "E1! _ _ _ - - - -"], { gain: 0.22, wet: 0.02, power: 0.8 });
  s.play("synthbass", [...line(a, "E2", step), ...line(a, "E2", step)], { from: 4, gain: 0.18, wet: 0.1, power: 0.3, legato: 0.7, swell: [0.7, 1.3] });
  s.play("synthbass", line(a, "E2", step), { from: 28, gain: 0.19, wet: 0.1, power: 0.45, legato: 0.7 });
  // 和音と、丸い笛が重なる
  s.play("epiano", comp(a, "D4", 4, ["- - x, - - - x _", "- - x, - - x, - -"]), { from: 12, gain: 0.17, pan: 0.2, wide: 0.5, wet: 0.45, power: 0.5, duck: 0.4, echo: [0.75, 0.3, 2] });
  s.play("glow", comp(a, "A3", 3, "x"), { from: 12, gain: 0.14, wide: 1, wet: 0.45, legato: 1.04, duck: 0.6, power: 0.5, swell: [0.5, 1] });
  s.play("soft", ["C5 _ _ _ _ _ ~B4 _", "~G4 _ _ _ _ _ - -", "A4 _ _ _ _ _ ~G4 _", "~E4 _ _ _ _ _ - -", "F4 _ _ _ ~A4 _ ~C5 _", "~E5 _ _ _ _ _ - -", "D5 _ _ _ ~B4 _ _ _", "~G#4 _ _ _ ~F4 _ - -"], { from: 12, gain: 0.13, pan: 0.05, wet: 0.5, power: 0.6, legato: 1, swell: [0.7, 1, 0.8] });
  // 出だしは、低い音がぽつぽつと、同じところを踏む
  s.play("blip", repeat(["A3! - - A3, - - A3, - - - - - - - G3, -"], 4), { gain: 0.42, pan: -0.2, wet: 0.35, power: 0.55, echo, swell: [0.6, 1] });
  s.play("glow", ["C4+E4+G4", "B3+E4+G4", "A3+C4+E4", "B3+D4+E4"], { gain: 0.15, wide: 1, wet: 0.55, legato: 1.04, power: 0.45, swell: [0.6, 1] });
  // 拍が消えて、息をひそめるところ。心臓の音だけが残る
  s.play("glass", ["E5 _ A5 _ _ _ B5, C6", "- - C5 _ _ _ G#5 _", "E5 _ A5 _ _ _ B5, C6", "- - F5 _ _ _ C5 _", "A5 _ D5 _ _ _ E5 F5", "- - D5 _ _ _ A5 _", "B5 _ A5 _ _ _ E5 _", "G#5 _ _ _ F5, _ - -"], { from: 20, gain: 0.23, pan: 0.15, wet: 0.65, power: 0.6, legato: 1.5, echo: [1.5, 0.4, 3] });
  s.play("glow", comp(calm, "E4", 3, "x"), { from: 20, gain: 0.23, wide: 1, wet: 0.6, legato: 1.05, power: 0.5, swell: [0.5, 0.7, 0.9, 1.1] });
  s.play("theremin", ["-", "-", "-", "- - - - ~C5 _ ~G#4 _", "A4 _ _ _ _ _ ~F4 _", "~D4 _ _ _ ~F4 _ _ _", "~E4 _ _ _ ~A4 _ _ _", "~G#4 _ _ _ _ _ - -"], { from: 20, gain: 0.13, pan: -0.25, wet: 0.65, power: 0.55, legato: 1 });
  s.beatOn("heart", repeat(["o . - - - - - -"], 8), { from: 20, gain: 0.42, wet: 0.05, swell: [0.6, 1.1] });
  // すき間から、細かい音が少しずつ明るくなって戻ってくる
  s.play("blip", line(a, "A3", ["a - c, a, b - d, b, c - e, c, d - c, b,", "e - d, c, d - c, b, c - b, a, b - c, d,"]), { from: 28, gain: 0.2, pan: 0.35, wet: 0.35, power: 0.75, duck: 0.4, swell: [0.2, 0.45, 0.75, 1] });
  s.play("soft", ["E5 _ _ _ A5 _ _ _", "~B5 _ ~C6 _ ~B5 _ ~A5 _", "E5 _ _ _ A5 _ _ _", "~G5 _ _ _ ~E5 _ _ _", "F5 _ _ _ A5 _ _ _", "C6 _ _ _ ~A5 _ ~E5 _", "E5 _ _ _ ~A5 _ ~B5 _", "~G#5 _ _ _ _ _ - -"], { from: 28, gain: 0.13, pan: 0.05, wet: 0.5, power: 0.75, legato: 1, echo: [0.75, 0.25, 2], swell: [0.8, 1, 0.9, 1.1, 0.7] });
  s.play("glow", comp(a, "A3", 3, "x"), { from: 28, gain: 0.15, wide: 1, wet: 0.45, legato: 1.04, duck: 0.6, power: 0.6, swell: [0.7, 1.1, 0.9] });
  s.play("glow", comp(a, "A3", 3, "x"), { from: 36, gain: 0.12, wide: 1, wet: 0.55, legato: 1.04, duck: 0.4, power: 0.45, swell: [1, 0.6] });
  s.play("glass", ["- - - - - - E5, A5", "-", "- - - - - - E5, C6", "- - - - - - B5, A5"], { gain: 0.26, pan: 0.3, wet: 0.65, legato: 2, echo: [1.5, 0.45, 3] });
  s.beatOn("kick8", [...rest(4), ...repeat(kick, 8), ...rest(8), ...repeat(kick, 6), ...repeat(["x - - - - - - - - - - - - - - -"], 3), "-"], { gain: 0.27, wet: 0.06 });
  s.beatOn("rim", [...rest(2), ...repeat(["- - - - o - - - - - - - o - - -", "- - - - o - - . - - - - o - . -"], 9), ...repeat(["- - - - - - - - - - - - . - - -"], 8), ...repeat(["- - - - o - - - - - - - o - - -", "- - - - o - - . - - - - o - . -"], 8)], { gain: 0.32, pan: 0.3, wet: 0.4, echo: [0.75, 0.25, 2] });
  s.beatOn("snap", [...repeat(["- - - - - - - - - - - - o - - -"], 7), "- - - - - - - - - - - - o - . o", ...rest(8), ...repeat(["- - - - - - - - - - - - o - - -"], 8)], { from: 12, gain: 0.2, pan: -0.05, wet: 0.35 });
  s.beatOn("hat", [...rest(4), ...repeat([". - . . o - . - . - . . o - . ."], 16), ...rest(8), ...repeat([". . o . . . o . . . o . . . o ."], 8), ...repeat([". - . . o - . - . - . . o - . ."], 6), ...rest(2)], { gain: 0.18, pan: -0.3 });
  s.mixer.add(wind(s.time(8), 5000, 300), s.time(80), 0.12, 0.2, 0.5);
  s.mixer.add(wind(s.time(8), 300, 6000), s.time(104), 0.14, -0.2, 0.5);
  return s.mixer.finish({ room: 0.86, damp: 0.35, drive: 1.1, air: 0.35 });
};

/** 探しているとき。鬼の側から見た曲で、脈を打つ低音のフィルターが、近づくにつれて開いていく */
const seek = () => {
  const s = new Song({ ...FORMS.seek, loose: 0.3 });
  const dark = harmony("A5 | A5 | A5 | Bb5/A | A5 | A5 | Bb5/A | A5");
  const pulse = harmony("Am | Am | Bb/A | Am | Am | F/A | Bb/A | Am");
  const a = harmony("Am | F | Dm | E7sus4 E7 | Am | F | Bb | E7");
  const climax = harmony("Am | C/G | F | Dm | Am | C/G | Bb | E7sus4 E7");
  const all = [...dark, ...pulse, ...a, ...a, ...climax, ...dark];
  const steps = "x - - - - - - - x - - - - - - -";
  s.pump([...rest(8), ...repeat(["x"], 8), ...repeat([steps], 8), ...repeat(["x x x x"], 16)], { back: 0.8 });
  // ずっと鳴り続ける低い脈。フィルターが開いて、近づいてくる
  s.play("synthbass", line(all, "E1", ["1! - 1, 1, 1 - 1, 1, 1! - 1, 1, 1 - 8, 1,", "1! - 1, 1, 1 - 1, 1, 1! - 1, 8, 1 - 5, 1,"], "1! - 1, 1, 1 - 1, 1, 1! - 1, 1, 1 - 1, 1,"), { gain: 0.4, wet: 0.08, power: 0.95, legato: 0.8, duck: 0.45, swell: [0.12, 0.2, 0.28, 0.4, 0.5, 0.62, 0.72, 0.85, 1, 1, 0.55, 0.25, 0.12] });
  s.play("sub", line(all, "E1", "1 _ _ _", "1 _ 1 _"), { gain: 0.12, wet: 0, power: 0.7, duck: 0.7, swell: [0.8, 1, 1, 1.1, 1.2, 0.8] });
  s.play("glow", comp(all.slice(0, 16), "E3", 2, "x"), { gain: 0.22, wide: 1, wet: 0.55, legato: 1.05, duck: 0.5, power: 0.45, swell: [0.6, 1] });
  s.play("glow", comp([...a, ...a], "C4", 3, "x", "x x"), { from: 16, gain: 0.21, wide: 1, wet: 0.5, legato: 1.05, duck: 0.6, power: 0.6, swell: [0.6, 0.8, 1.1] });
  // 音を外したようなガラスの合図
  const sign = ["-", "- - - - - - E6, _", "-", "- - F6, _ E6, _ - -", "-", "- - - - - - E6, _", "-", "- - Bb5, _ A5, _ - -"];
  s.play("glass", sign, { gain: 0.15, pan: 0.4, wet: 0.7, legato: 2, echo: [1.5, 0.45, 3] });
  s.play("glass", sign, { from: 40, gain: 0.15, pan: -0.4, wet: 0.7, legato: 2, echo: [1.5, 0.45, 3], swell: [1, 0.6] });
  // 呼ぶ声。はじめは遠くから、2 回目は 1 オクターブ下の声と重なる
  const call = ["E5 _ _ _ ~A5 _ _ _", "~C6 _ ~B5 _ ~A5 _ _ _", "F5 _ _ _ ~A5 _ ~F5 _", "~E5 _ _ _ ~G#5 _ _ _", "A5 _ _ _ ~C6 _ _ _", "~C6 _ _ _ ~A5 _ ~F5 _", "D6 _ _ _ ~Bb5 _ ~F5 _", "~E5 _ _ _ _ _ - -"];
  s.play("theremin", call, { from: 16, gain: 0.17, pan: 0.15, wet: 0.65, power: 0.7, legato: 1, swell: [0.7, 1, 0.9, 1.1, 0.7] });
  s.play("theremin", call, { from: 24, gain: 0.15, pan: 0.2, wet: 0.6, power: 0.75, legato: 1 });
  s.play("lead", call, { from: 24, gain: 0.22, pan: -0.15, wet: 0.45, power: 0.5, legato: 1, shift: -12, swell: [0.6, 1.1] });
  // 細かく上り下りする音
  const run = ["a c, b, d c, e d, c, a c, b, d c, b, d, c,", "e d, c, d b, c, a, b, e d, c, d b, c, d, e,"];
  s.play("blip", line([...a, ...climax], "A3", run, "a c, b, d c, b, a, b, a c, b, d c, b, a, b,"), { from: 24, gain: 0.3, both: 0.55, wet: 0.35, power: 0.8, duck: 0.35, swell: [0.2, 0.5, 0.75, 1, 1] });
  s.play("blip", line(dark, "A3", "a - - b, - - c, - a - - b, - - - -"), { from: 40, gain: 0.22, pan: 0.3, wet: 0.5, power: 0.6, swell: [0.9, 0.4, 0.15], echo: [0.75, 0.4, 3] });
  const song = ["A4 _ _ _ E5 _ ~D5 ~C5", "E5 _ _ _ ~G5 _ ~E5 _", "A5 _ _ ~G5 ~F5 _ ~C5 _", "D5 _ _ _ ~F5 _ ~A5 _", "C6 _ _ _ ~B5 _ ~A5 _", "G5 _ _ _ ~E5 _ ~C5 _", "D5 _ _ _ ~F5 _ ~Bb5 _", "B5 _ ~A5 _ ~G#5 _ _ _"];
  s.play("lead", song, { from: 32, gain: 0.36, pan: 0.05, wet: 0.4, power: 0.85, legato: 1, echo: [0.75, 0.25, 3], swell: [0.95, 1, 0.95, 1.1] });
  s.play("supersaw", comp(climax, "D4", 3, "x _ _ _ _ _ _ _", "x _ _ _ x _ _ _"), { from: 32, gain: 0.2, wide: 1, wet: 0.4, power: 0.6, legato: 0.98, duck: 0.75 });
  s.play("theremin", ["E5 _ _ _ _ _ ~F5 _", "~E5 _ _ _ _ _ - -", "-", "-", "A4 _ _ _ _ _ ~Bb4 _", "~A4 _ _ _ _ _ - -"], { from: 40, gain: 0.13, pan: 0.2, wet: 0.7, power: 0.55, legato: 1 });
  // 足音。だんだん速くなり、盛り上がりでは四つ打ちに、大きなスネアが加わる
  s.beatOn("kick8", [...rest(8), ...repeat(["o - - - - - - - - - - - - - - -"], 8), ...repeat(["o - - - - - - - o - - - - - - -"], 8)], { gain: 0.36, wet: 0.2, swell: [0.6, 0.8, 1, 1.1] });
  s.beatOn("kick9", [...repeat(["x - x - x - x -"], 15), "x - x - x - o o"], { from: 24, gain: 0.4, wet: 0.04, swell: [0.7, 0.95, 1, 1] });
  s.beatOn("kick8", ["x", "- - - - - - . o", "o", "- - - - - - . o", "o", "- - - - - - . .", ".", "-"], { from: 40, gain: 0.36, wet: 0.3 });
  s.beatOn("gated", [...repeat(["- - x - - - x -"], 7), "- - x - - o x x"], { from: 32, gain: 0.23, wet: 0.35 });
  s.beatOn("clap9", [...repeat(["- - o - - - o -"], 7), "- - o - o - oooo"], { from: 24, gain: 0.34, wet: 0.35, swell: [0.6, 1] });
  s.beatOn("hat", [...repeat(["- - . - - - . - - - . - - - . ."], 8), ...repeat([". . o . . . o . . . o . . . o ."], 16)], { from: 16, gain: 0.2, pan: 0.3, swell: [0.6, 1] });
  s.beatOn("open", repeat(["- o - o - o - o"], 8), { from: 32, gain: 0.13, pan: -0.25 });
  s.beatOn("tick", repeat(["- - - - o - - -"], 16), { gain: 0.26, pan: -0.4, wet: 0.6, echo: [0.75, 0.4, 3] });
  s.beatOn("cymbal", ["x", ...rest(7), "o"], { from: 32, gain: 0.1, pan: -0.2, wet: 0.4 });
  s.mixer.add(wind(s.time(16), 250, 7000), s.time(112), 0.13, 0.1, 0.4);
  s.mixer.add(wind(s.time(12), 6000, 250), s.time(160), 0.1, -0.1, 0.5);
  return s.mixer.finish({ room: 0.88, damp: 0.3, drive: 1.1, air: 0.3 });
};

/** 追いかけ。うなる低音と細かいドラムの、ドラムンベース。starts のどこから始めても、出だしになる */
const chase = () => {
  const s = new Song({ ...FORMS.chase, loose: 0.3 });
  const a = harmony("Am | Am | G | G | F | F | E7sus4 | E7 | Am | Am | G | C | F | Dm | E7sus4 | E7");
  const b = harmony("Fmaj7 | Fmaj7 | G6 | G6 | Em7 | Em7 | Am7 | Am9 | Fmaj7 | Fmaj7 | G6 | G6 | E7sus4 | E7sus4 | E7 | E7");
  const d = harmony("A5 | A5 | A5 | Bb5 | A5 | A5 | C5 | Bb5 | A5 | A5 | A5 | Bb5 | G5 | G5 | F#7 | F#7");
  // 1 音高くなった主題。終わりの 2 小節で、始まりの調へ戻る
  const high = harmony("Bm | Bm | A | A | G | G | F#7sus4 | F#7 | Bm | Bm | A | D | G | Em | E7sus4 | E7");
  const kick = ["x - - - - - - - - - x - - - - -", "x - - - - - - o - - x - - - - -"];
  const roll = ["x - - o - - - - - - x - - o - -", "x - - - - - x - - - x - - - o -"];
  const kicks = [...repeat(kick, 8), ...repeat(kick, 8), ...repeat(roll, 8), ...repeat(kick, 8)];
  s.pump(kicks, { back: 0.9 });
  // うねる低音
  const low = ["1! _ _ - 1 _ - 1 _ _ - 1, - 1 3 -", "1! _ _ - 1 _ - 1 _ _ - 5, - 5 8 -"];
  const glide = ["1! _ _ _ _ _ _ - - - 1 _ _ - 1, -", "1! _ _ _ _ _ - 1, - - 5 _ _ - 8, -"];
  const growl = [
    "A1! _ - A1 - A1, C2 - A1! _ - G1 - A1 - -", "A1! _ - A1 - A1, C2 - D2! _ - C2 - A1 - -", "A1! _ - A1 - A1, C2 - A1! _ - G1 - A1 - -", "Bb1! _ _ _ - Bb1, - Bb1 - A2, - Bb1 - D2 - F2",
    "A1! _ - A1 - A1, C2 - A1! _ - G1 - A1 - -", "A1! _ - A1 - A1, C2 - E2! _ - D2 - C2 - -", "C2! _ - C2 - C2, E2 - G2! _ - E2 - C2 - -", "Bb1! _ _ _ - Bb1, - Bb1 - Bb1, - D2 - F2 - Bb1",
  ];
  const growls = [...growl, ...growl.slice(0, 4), "G1! _ - G1 - G1, Bb1 - G1! _ - F1 - G1 - -", "G1! _ - G1 - G1, Bb1 - D2! _ - C2 - Bb1 - -", "F#1! _ - F#1 - F#1, A#1 - C#2! _ - A#1 - F#1 - -", "F#1! - F#1 - A#1! - A#1 - C#2! - C#2 - E2! E2 E2 E2"];
  s.play("reese", [...line(a, "E1", low), ...line(b, "E1", glide), ...growls, ...line(high, "E1", low)], { gain: 0.4, wet: 0.04, power: 0.75, legato: 0.92, duck: 0.35, swell: [0.8, 0.8, 0.7, 0.7, 1.1, 1.2, 0.9, 0.9] });
  s.play("acid", growls, { from: 32, gain: 0.25, wet: 0.15, power: 0.8, shift: 12, legato: 0.8, swell: [0.45, 0.7, 0.6, 1.1] });
  // 主題
  const lead = [
    "E4 _ _ _ A4! _ _ _", "_ _ _ _ B4 _ C5 _", "B4! _ _ A4 _ _ E4 _", "- - D4 _ E4 _ G4 _", "A4! _ _ _ C5 _ _ _", "_ _ _ _ D5 _ E5 _", "E5! _ _ D5 _ _ B4 _", "_ _ _ _ G#4 _ B4 _",
    "E4 _ _ _ A4! _ _ _", "_ _ _ _ C5 _ E5 _", "D5! _ _ B4 _ _ G4 _", "E5! _ _ _ G5 _ _ _", "A5! _ _ G5 _ _ F5 _", "_ _ _ _ E5 _ D5 _", "E5! _ _ _ _ _ D5 _", "B4 _ _ _ G#4 _ - -",
  ];
  for (const [from, shift] of [[0, 0], [48, 2]] as const) {
    // 終わりの 2 小節は、もとの高さに戻す
    const parts = shift ? [[0, 14, shift], [14, 16, 0]] as const : [[0, 16, 0]] as const;
    for (const [start, end, up] of parts) {
      const at = from + start;
      const phrase = lead.slice(start, end);
      s.play("lead", phrase, { from: at, shift: up, gain: 0.42, pan: 0.05, wet: 0.3, power: 0.9, legato: 0.95, echo: [0.75, 0.2, 2] });
      s.play("supersaw", phrase, { from: at, shift: up + 12, gain: shift ? 0.25 : 0.15, both: 0.5, wet: 0.35, power: 0.6, legato: 0.9, duck: 0.4 });
    }
  }
  const run = ["a! c, b, d a, c, b, d, a! c, b, d c, e, d, c,", "a! c, b, d a, c, b, d, e! d, c, d b, c, a, b,"];
  s.play("blip", line(a, "A4", run), { gain: 0.2, both: 0.6, wet: 0.25, power: 0.7, duck: 0.5, swell: [0.7, 0.9, 0.8, 1.1] });
  s.play("blip", line(high, "A4", run), { from: 48, gain: 0.22, both: 0.6, wet: 0.25, power: 0.85, duck: 0.5, swell: [0.9, 1.1] });
  s.play("supersaw", comp(a, "C4", 3, ["x! _ - - - - x, - - - x _ - - - -", "- - x, - - - x _ - - - - x, - - -"]), { gain: 0.25, wide: 1, wet: 0.35, power: 0.65, duck: 0.5 });
  s.play("supersaw", comp(high, "C4", 3, ["x! _ - - - - x, - - - x _ - - - -", "- - x, - - - x _ - - - - x, - - -"]), { from: 48, gain: 0.27, wide: 1, wet: 0.35, power: 0.75, duck: 0.5 });
  s.play("glow", comp([...a, ...b], "G4", 3, "x"), { gain: 0.15, wide: 1, wet: 0.45, legato: 1.05, duck: 0.7, power: 0.7, swell: [0.6, 0.6, 1, 1] });
  s.play("glow", comp(high, "G4", 3, "x"), { from: 48, gain: 0.13, wide: 1, wet: 0.45, legato: 1.05, duck: 0.7, power: 0.8 });
  // 見晴らしの開けるところ。長い旋律を、まぶしい和音が支える
  const open = [
    "C5 _ _ _ _ _ _ _", "E5 _ _ _ _ _ ~C5 _", "~D5 _ _ _ _ _ _ _", "B4 _ _ _ _ _ ~D5 _", "~E5 _ _ _ _ _ _ _", "G5 _ _ _ _ _ ~E5 _", "~E5 _ _ _ _ _ ~C5 _", "~B4 _ _ _ ~A4 _ _ _",
    "A5 _ _ _ _ _ _ _", "~G5 _ _ _ ~F5 _ ~E5 _", "~G5 _ _ _ _ _ _ _", "~E5 _ _ _ ~D5 _ ~B4 _", "E5 _ _ _ _ _ _ _", "A5 _ _ _ _ _ ~B5 _", "~B5 _ _ _ _ _ _ _", "~G#5 _ _ _ ~E5 _ ~D5 _",
  ];
  s.play("lead", open, { from: 16, gain: 0.33, both: 0.25, wet: 0.45, power: 0.75, legato: 1, echo: [0.75, 0.25, 3], swell: [0.9, 1, 0.95, 1.1] });
  s.play("supersaw", comp(b, "E4", 4, "x _ _ _ _ _ _ _"), { from: 16, gain: 0.2, wide: 1, wet: 0.4, power: 0.65, legato: 1, duck: 0.8, swell: [0.8, 1, 0.9, 1.2] });
  s.play("epiano", comp(b, "E5", 3, ["- - x - - x, - -", "- - x, - - x - x,"]), { from: 16, gain: 0.17, pan: 0.3, wide: 0.5, wet: 0.4, power: 0.8, echo: [0.75, 0.35, 2] });
  // うなる低音のあいだは、短い和音と警告のような音だけにする
  s.play("supersaw", comp(d, "A4", 2, ["x! - - - - - - - - - - - - - - -", "- - - - - - x, - - - x! - - - - -"]), { from: 32, gain: 0.3, wide: 0.9, wet: 0.45, power: 0.85, echo: [0.75, 0.35, 3] });
  s.play("chip", ["E5 - E5, - - - E5 - E5, - - - F5 - E5 -", "-", "E5 - E5, - - - E5 - E5, - - - G5 - E5 -", "F5 - F5, - D5 - F5, - Bb5 - F5, - D5 - F5, -"], { from: 40, gain: 0.13, pan: -0.3, wet: 0.35, legato: 0.7, echo: [0.75, 0.35, 2] });
  s.play("chip", ["D5 - D5, - - - D5 - D5, - - - Eb5 - D5 -", "-", "C#5 E5 F#5 A#5 C#5 E5 F#5 A#5 C#5 E5 F#5 A#5 C#5 E5 F#5 A#5", "C#5 E5 F#5 A#5 E5 F#5 A#5 C#6 F#5 A#5 C#6 E6 A#5 C#6 E6 F#6"], { from: 44, gain: 0.1, pan: -0.3, wet: 0.35, legato: 0.7, swell: [0.8, 1.2] });
  s.beatOn("kick9", kicks, { gain: 0.44, wet: 0.03 });
  const snare = ["- - - - x - - . - . - - x - - .", "- - - - x - - . - . - . x - - ."];
  const fill = "- - - - x - - o - o - o x o x x";
  const eight = [...repeat(snare, 3), snare[0]!, fill];
  s.beatOn("snap", [...eight, ...eight, ...eight, ...repeat(snare, 3), snare[0]!, snare[1]!, ...eight, ...repeat(snare, 3), "- - - - x - - o - - o - x - o -", "o-o-o-o-ooooxxxx", ...eight, ...eight], { gain: 0.31, wet: 0.16 });
  s.beatOn("clap9", repeat(["- x - x"], 16), { from: 48, gain: 0.3, wet: 0.25 });
  s.beatOn("hat", [...repeat(["o . x . o . x . o . x . o . x ."], 16), ...repeat(["o . . o . . o . o . . o . . o ."], 16), ...repeat(["x . o . x . o . x . o . x . o ."], 32)], { gain: 0.19, pan: 0.25 });
  s.beatOn("ride", [...rest(16), ...repeat(["x - o - x - o -"], 16), ...rest(16), ...repeat(["x - o - x - o -"], 16)], { gain: 0.12, pan: -0.3 });
  s.beatOn("shaker", repeat([". . o . . o . . o . . . o . . ."], 64), { gain: 0.16, pan: -0.4 });
  s.beatOn("tom", [...repeat(["-", "- - - - - - - - - - - - - o - o", "-", "- - - - - - o - - o - - o - o o"], 4)], { from: 32, gain: 0.26, pan: 0.2, wet: 0.25 });
  s.beatOn("cymbal", Array.from({ length: FORMS.chase.bars }, (_, i) => (i % 16 === 0 ? "x" : i % 8 === 0 ? "o" : "-")), { gain: 0.13, pan: -0.2, wet: 0.3 });
  for (const bar of [16, 32, 48, 64]) s.mixer.add(wind(s.time(8), 400, 9000), s.time(bar * 4 - 8), 0.12, 0.15, 0.3);
  return s.mixer.finish({ room: 0.74, drive: 1.4, air: 0.25 });
};

/** 残り 1 分。1 秒に 2 拍なので、時計も時報も拍にぴったり合う。ちょうど 60 秒 */
const last = () => {
  const s = new Song({ ...FORMS.last, loose: 0.2 });
  const intro = harmony("Am | Am | F | F | Dm | E7");
  const a = harmony("Am | F | C | G | Am | F | Dm | E7");
  const four = "x - x - x - x -";
  const kicks = [...rest(6), ...repeat([four], 7), "x - x - x - - -", ...repeat([four], 7), "x - x - - - - -", ...repeat([four], 6), "xxxxxxxx", "-"];
  s.pump([...repeat(["x"], 6), ...kicks.slice(6)], { back: 0.85 });
  // 1 秒ごとの時計。最後の 10 秒は、時報が数える
  s.beatOn("tick", repeat(["x - . - o - . - x - . - o - . -"], 30), { gain: 0.46, pan: 0.2, wet: 0.35 });
  s.beatOn("tock", repeat(["- - - - x - - - - - - - x - - -"], 30), { gain: 0.36, pan: -0.2, wet: 0.35 });
  s.play("beep", [...repeat(["B5 - - - B5 - - -"], 4), "B5! - - - B5! - - -"], { from: 25, gain: 0.22, wet: 0.35, legato: 0.8, power: 0.85 });
  s.play("beep", ["B6! - - - B6! - - -"], { from: 29, gain: 0.12, wet: 0.4, legato: 0.8, power: 0.85 });
  s.beatOn("heart", repeat(["o . - - o . - -"], 6), { gain: 0.45, wet: 0.05 });
  // 低音は、拍の裏を打つ
  s.play("sub", line(intro, "E1", "1 _ _ _ 1 _ _ -"), { gain: 0.34, wet: 0, power: 0.75 });
  s.play("synthbass", line(intro, "E1", "1 - 1, - 1, - 1, - 1 - 1, - 1, - 8, -"), { gain: 0.36, wet: 0.08, power: 0.5, legato: 0.8, swell: [0.4, 1.2] });
  const melody = ["E4 _ A4! _ _ _ B4 C5", "C5! _ _ A4 F4 _ A4 _", "G4 _ C5! _ _ _ D5 E5", "D5! _ _ B4 G4 _ B4 _", "E5! _ _ _ A5 _ G5 E5", "F5! _ _ E5 C5 _ A4 _", "D5 _ F5! _ _ _ E5 D5", "E5! _ _ _ G#5 _ B5 _"];
  const bounce = "- 1, 1 1, - 1, 1 1, - 1, 1 1, - 1, 8 1,";
  const run = ["a! b, c, a, b! c, d, b, c! d, e, c, d! c, b, c,", "e! d, c, d, c! b, c, a, b! c, d, b, c! d, e, d,"];
  for (const [n, from, shift] of [[0, 6, 0], [1, 14, 0], [2, 22, 2]] as const) {
    // 最後の小節は、音を止めて時報だけを残す
    const cut = (list: string[]) => (n < 2 ? list : list.slice(0, 7));
    s.play("synthbass", cut(line(a, "E1", bounce)), { from, shift, gain: 0.44, wet: 0.06, power: 0.6 + n * 0.17, legato: 0.8, duck: 0.3 });
    s.play("sub", cut(line(a, "E1", "1 _ _ _ 1 _ _ _")), { from, shift, gain: 0.21, wet: 0, power: 0.75, duck: 0.8 });
    s.play("glow", cut(comp(a, "E4", 3, "x")), { from, shift, gain: 0.15, wide: 1, wet: 0.45, legato: 1.04, duck: 0.75, power: 0.6 + n * 0.15 });
    s.play("blip", cut(line(a, "A3", run)), { from, shift, gain: 0.26, both: 0.55, wet: 0.3, power: 0.9, duck: 0.35, swell: n === 0 ? [0.15, 0.3, 0.5] : n === 1 ? [0.5, 0.75, 1] : [1, 1.1] });
    s.play("lead", cut(melody), { from, shift, gain: n === 0 ? 0.36 : 0.38, pan: 0.05, wet: 0.4, power: 0.6 + n * 0.15, legato: 0.95, echo: [0.75, 0.25, 3], swell: [0.9, 1.05] });
    if (n > 0) s.play("supersaw", cut(melody), { from, shift: shift + 12, gain: 0.13 + n * 0.04, both: 0.5, wet: 0.4, power: 0.65, legato: 0.92, duck: 0.4 });
    if (n > 0) s.play("supersaw", cut(comp(a, "C4", 3, "x! _ - x _ - x _ - x _ - x _ x _")), { from, shift, gain: 0.22 + n * 0.02, wide: 1, wet: 0.35, power: 0.55 + n * 0.15, duck: 0.6 });
    if (n > 1) s.play("chip", cut(line(a, "A4", "a b c d e d c b a b c d e f e d")), { from, shift, gain: 0.07, pan: -0.35, wet: 0.35, legato: 0.6, swell: [0.8, 1.1] });
  }
  s.play("acid", ["-", "-", "-", "- - - - A2 - - A2, - - C3 - A2, - - -", "D3 - - D3, - - A2 - - - D3 - F3 - - -", "E3 - E3, - G#3 - E3, - B3 - G#3, - E3 G#3 B3 E4"], { gain: 0.2, pan: 0.15, wet: 0.4, power: 0.8, legato: 0.8, swell: [0.3, 0.3, 0.6, 1.1], echo: [0.75, 0.35, 2] });
  s.beatOn("kick9", kicks, { gain: 0.48, wet: 0.03, swell: [1, 1] });
  s.beatOn("clap9", [...repeat(["- - x - - - x -"], 7), "- - x - - o x o", ...repeat(["- - x - - - x -"], 7), "- - x - oooooooo", ...repeat(["- - x - - - x -"], 6), "- - x - - - x -", "-"], { from: 6, gain: 0.44, wet: 0.25, swell: [0.8, 1, 1] });
  s.beatOn("open", [...repeat(["- x - x - x - x"], 23), "-"], { from: 6, gain: 0.1, pan: -0.2, swell: [0.6, 1, 1.1] });
  s.beatOn("hat", [...repeat([". . o . . . o . . . o . . . o ."], 8), ...repeat(["o . x . o . x . o . x . o . x ."], 15), "-"], { from: 6, gain: 0.2, pan: 0.3 });
  // 時報の数え終わりに向けて、スネアが細かくなっていく
  s.beatOn("snap", ["- - - - - - - -", "o - - - o - - -", "o - o - o - o -", "oooooooo", "oooooooo xxxxxxxx", "o"], { from: 24, gain: 0.26, wet: 0.2, swell: [0.5, 0.7, 1.1] });
  s.beatOn("cymbal", ["x", ...rest(7), "x", ...rest(7), "x", ...rest(6), "x"], { from: 6, gain: 0.13, pan: -0.2, wet: 0.35 });
  for (const [bar, bars] of [[2, 4], [12, 2], [20, 2], [25, 5]] as const) s.mixer.add(wind(s.time(bars * 4), 300, 9000), s.time(bar * 4), 0.13, 0.1, 0.35);
  return s.mixer.finish({ room: 0.8, drive: 1.3, air: 0.25 });
};

/** 終わったあと。エンドロールのように明るいディスコ */
const after = () => {
  const s = new Song({ ...FORMS.after, swing: 0.1, grid: 0.25, loose: 0.6 });
  const a = harmony("Fmaj9 | G13 | Em7 | Am7 | Dm7 | G13 | Cmaj9 | Gm9 C9");
  const b = harmony("Dm7 | G13 | Em7 | A7b9 | Dm9 | G13 | Gm7 | C9");
  const all = [...a, ...a, ...b, ...a];
  const tune = ["G4 _ C5! _ _ _ D5 E5", "D5! _ _ C5 B4 _ G4 _", "B4 _ D5! _ _ _ E5 G5", "E5! _ _ D5 C5 _ B4 _", "A4 _ D5! _ _ _ E5 F5", "E5! _ _ D5 B4 _ D5 _", "E5! _ _ D5 B4 _ G4 _", "A4 _ _ _ G4 _ - -"];
  const second = ["F5! _ _ E5 D5 _ A4 _", "B4 _ D5 _ E5 _ _ _", "G5! _ _ E5 D5 _ B4 _", "C#5 _ E5 _ G5 _ _ _", "A5! _ _ F5 E5 _ D5 _", "E5 _ _ _ B4 D5 E5 G5", "F5! _ _ D5 Bb4 _ D5 _", "E5 _ _ _ G5 _ - -"];
  const four = "x - x - x - x -";
  s.pump([...repeat(["x - - - x - - -"], 8), ...repeat([four], 24)], { back: 0.8 });
  s.play("epiano", comp(all, "E4", 4, ["x _ - x, - - x -", "- - x _ - x, - -"], "x _ - x, x _ - x,"), { gain: 0.2, pan: -0.2, wide: 0.5, wet: 0.3, power: 0.8, swell: [1, 0.85, 0.95, 0.9] });
  s.play("epiano", tune, { gain: 0.33, pan: 0.15, wet: 0.35, power: 0.9, legato: 1.1, echo: [0.75, 0.25, 2] });
  s.play("lead", tune, { from: 8, gain: 0.38, pan: 0.05, wet: 0.35, power: 0.65, echo: [0.75, 0.25, 2], swell: [0.9, 1.05] });
  s.play("soft", second, { from: 16, gain: 0.21, pan: 0.1, wet: 0.45, power: 0.85, echo: [0.75, 0.25, 3], swell: [0.9, 1, 1.1] });
  s.play("glass", second, { from: 16, gain: 0.09, pan: 0.3, wet: 0.5, power: 0.6, shift: 12 });
  s.play("lead", tune, { from: 24, gain: 0.4, pan: 0.05, wet: 0.35, power: 0.8, echo: [0.75, 0.25, 2] });
  s.play("supersaw", tune, { from: 24, gain: 0.16, both: 0.5, wet: 0.4, power: 0.6, shift: 12, duck: 0.3 });
  // 指ではじいたような、オクターブで跳ねる低音
  const funk = ["1! - - 8, - - 1 - 1, - 8 - - 5 8, -", "1! - - 8, - - 1 - 1, - 8 - 5 - 3, -"];
  s.play("synthbass", line(all.slice(8), "E1", funk, "1! - - 8, - - 1 - 1! - - 8, - - 1 -"), { from: 8, gain: 0.5, wet: 0.06, power: 0.65, legato: 0.85, duck: 0.15 });
  s.play("sub", line(all, "E1", "1 _ _ - 1 _ _ -", "1 _ _ - 1 _ _ -"), { gain: 0.2, wet: 0, power: 0.7, duck: 0.6, swell: [1, 0.9] });
  // 弦のような、上に乗るまぶしい和音
  s.play("supersaw", comp(all.slice(8), "A4", 3, ["- - - x, - - x - - - x, - - - x _", "- - - x, - - x - - x, - - x _ - -"], "- - x, - - - x _ - - x, - - - x _"), { from: 8, gain: 0.24, wide: 1, wet: 0.35, power: 0.6, duck: 0.4, swell: [0.7, 0.8, 1.1] });
  s.play("glow", comp(plain(all), "G4", 3, "x", "x x"), { gain: 0.14, wide: 1, wet: 0.45, legato: 1.05, duck: 0.7, power: 0.65, swell: [0.5, 0.8, 1, 0.9] });
  s.play("strings", ["A4", "B4", "D5", "C5", "F5", "E5", "D5", "D5 E5"], { from: 24, gain: 0.17, both: 0.55, wet: 0.45, legato: 1.03, power: 0.65 });
  // ゲーム機のような、きらきらした音
  const spark = line(all.slice(8), "G5", ["a, - b, - c, - d, - c, - b, - a, - b, -", "d, - c, - b, - c, - a, - b, - c, - d, -"], "a, - b, - c, - b, - a, - b, - c, - b, -");
  s.play("chip", spark, { from: 8, gain: 0.07, pan: 0.45, wet: 0.45, legato: 0.6, duck: 0.4, swell: [0.6, 0.8, 1.1], echo: [0.75, 0.3, 2] });
  s.beatOn("kick9", [...repeat([four], 15), "x - x - x - - x", ...repeat([four], 7), "x - x - x x - -"], { from: 8, gain: 0.44, wet: 0.03 });
  s.beatOn("kick9", ["x - - - x - - -", ...repeat(["x - - - x - - -"], 6), "x - x - x x x x"], { gain: 0.3, wet: 0.05, swell: [0.7, 1] });
  s.beatOn("clap9", [...rest(4), ...repeat(["- - x - - - x -"], 11), "- - x - - x x -", ...repeat(["- - x - - - x -"], 7), "- - x - - o xoxo", ...repeat(["- - x - - - x -"], 7), "- - x - x - x -"], { gain: 0.44, pan: 0.05, wet: 0.3 });
  s.beatOn("open", [...rest(8), ...repeat(["- x - x - x - x"], 24)], { gain: 0.09, pan: -0.25 });
  s.beatOn("hat", [...repeat(["o - . - o - . . o - . - o . . -"], 8), ...repeat(["o . . o o . . o o . . o o . . o"], 24)], { gain: 0.18, pan: 0.3 });
  s.beatOn("shaker", repeat([". . o . . . o . . . o . . . o ."], 24), { from: 8, gain: 0.14, pan: 0.4 });
  s.beatOn("tom", [...rest(7), "- - - - - - - - o - o o x - x x", ...rest(7), "- - - - - - - - - - o - o - x x"], { from: 8, gain: 0.18, pan: 0.2, wet: 0.2 });
  s.beatOn("cymbal", ["x", ...rest(7), "o", ...rest(7), "x"], { from: 8, gain: 0.11, pan: -0.25, wet: 0.35 });
  for (const bar of [8, 24]) s.mixer.add(wind(s.time(8), 400, 8000), s.time(bar * 4 - 8), 0.1, 0.1, 0.35);
  return s.mixer.finish({ room: 0.78, drive: 1.2, air: 0.25 });
};

export const ELECTRONIC: Record<Tune, () => Sides> = { wait, hide, seek, chase, last, after };
