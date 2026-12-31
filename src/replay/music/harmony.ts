// 和音の進み方から、伴奏の音を決める。音は「A4 _ A4, -」のような楽譜の文字 (song.ts) にして返す
const NAMES: ReadonlyArray<string> = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitchClass = (name: string) => (LETTERS[name[0]!]! + (name[1] === "#" ? 1 : name[1] === "b" ? 11 : 0)) % 12;
const nameOf = (note: number) => `${NAMES[note % 12]!}${Math.floor(note / 12) - 1}`;

/** 音名 (D4, Eb4, F#4) → MIDI の番号 */
export const midi = (name: string): number => {
  const m = name.match(/^([A-G])([#b]?)(\d)$/);
  if (!m) throw new Error(`音名ではありません: ${name}`);
  return LETTERS[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
};

/** 和音の種類 → 根音からの高さ [半音]。3 度・5 度・7 度・9 度・13 度の順 */
const KINDS: Record<string, ReadonlyArray<number>> = {
  "": [0, 4, 7], m: [0, 3, 7], 5: [0, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], "7sus4": [0, 5, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], m7b5: [0, 3, 6, 10],
  69: [0, 4, 7, 9, 2], maj9: [0, 4, 7, 11, 2], m9: [0, 3, 7, 10, 2], 9: [0, 4, 7, 10, 2], "7b9": [0, 4, 7, 10, 1], 13: [0, 4, 7, 10, 2, 9],
};
interface Chord {
  root: number;
  kind: ReadonlyArray<number>;
  /** いちばん低い音 (D/F# の F#) */
  bass: number;
}
const chordOf = (text: string): Chord => {
  const m = text.match(/^([A-G][#b]?)([a-z0-9]*)(?:\/([A-G][#b]?))?$/);
  const kind = m && KINDS[m[2]!];
  if (!m || !kind) throw new Error(`和音ではありません: ${text}`);
  const root = pitchClass(m[1]!);
  return { root, kind, bass: m[3] ? pitchClass(m[3]) : root };
};

/** 小節ごとの和音。1 小節に 2 つあれば、前半と後半に分ける */
export type Harmony = ReadonlyArray<ReadonlyArray<Chord>>;
/** 「Dm | Bb A7 | Dm」のように書いた和音の進み方を読む */
export const harmony = (text: string): Harmony => text.split("|").map((bar) => bar.trim().split(/\s+/).map(chordOf));

const above = (pc: number, low: number) => low + ((((pc - low) % 12) + 12) % 12);
/** 和音の音を、low から上へ順に積む */
const stack = ({ root, kind }: Chord, low: number, count: number) => {
  const out: number[] = [];
  for (let note = low; out.length < count; note++) if (kind.includes((((note - root) % 12) + 12) % 12)) out.push(note);
  return out;
};

/** pattern の区切りごとに、その時の和音を当てはめる */
const fill = (list: Harmony, patterns: string | ReadonlyArray<string>, split: string | undefined, f: (letter: string, chord: Chord, bar: number) => string) =>
  list.map((chords, n) => {
    const all = typeof patterns === "string" ? [patterns] : patterns;
    const tokens = (chords.length > 1 && split ? split : all[n % all.length]!).split(/\s+/);
    return tokens.map((token, i) => token.replace(/[a-hx1-9]/g, (letter) => f(letter, chords[Math.floor((i / tokens.length) * chords.length)]!, n))).join(" ");
  });

/**
 * 決まった動きの伴奏。pattern の数字は根音から数えた音 (1 は最低音, 3, 5, 7, 8)、a〜h は low から上に積んだ和音の音。
 * split は、1 小節に和音が 2 つあるときの動き
 */
export const line = (list: Harmony, low: string, patterns: string | ReadonlyArray<string>, split?: string): ReadonlyArray<string> => {
  const floor = midi(low);
  return fill(list, patterns, split, (letter, chord) => {
    if (/[a-h]/.test(letter)) return nameOf(stack(chord, floor, 8)["abcdefgh".indexOf(letter)]!);
    const root = above(chord.root, floor);
    const [, third = 7, fifth = third, seventh = 12] = chord.kind;
    const step: Record<string, number> = { 3: third, 5: fifth, 7: seventh, 8: 12 };
    return nameOf(letter === "1" ? above(chord.bass, floor) : root + (step[letter] ?? 0));
  });
};

/** 和音を重ねて鳴らす伴奏。前の和音からいちばん近い音へ動くように、積み方を選ぶ。pattern の x が和音 */
export const comp = (list: Harmony, center: string, count: number, patterns: string | ReadonlyArray<string>, split?: string): ReadonlyArray<string> => {
  const middle = midi(center);
  const voicings = new Map<Chord, string>();
  let before: ReadonlyArray<number> | undefined;
  for (const chord of list.flat()) {
    // 音の数が足りないときは、低音が受け持つ根音から省く。13 度まであるときは、響きの変わらない 5 度も省く
    const full = chord.kind.length > 5 ? chord.kind.toSpliced(2, 1) : chord.kind;
    const kind = full.length > count ? full.slice(full.length - count) : full;
    let best: { notes: ReadonlyArray<number>; cost: number } | undefined;
    for (let low = middle - 11; low <= middle + 2; low++) {
      const notes = stack({ ...chord, kind }, low, count);
      if (notes[0] !== low) continue;
      const mean = notes.reduce((a, b) => a + b, 0) / count;
      const cost = Math.abs(mean - middle) * (before ? 0.5 : 1) + (before ? notes.reduce((sum, v, i) => sum + Math.abs(v - before![i]!), 0) : 0);
      if (!best || cost < best.cost) best = { notes, cost };
    }
    before = best!.notes;
    voicings.set(chord, best!.notes.map(nameOf).join("+"));
  }
  return fill(list, patterns, split, (_, chord) => voicings.get(chord)!);
};
