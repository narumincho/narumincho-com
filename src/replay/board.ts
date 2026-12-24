// 右下の表示 (第1回の動画と同じ形)。ゲームの経過時間と、写している人の顔と賞金を出す。賞金がない回は、逃げていた秒数を出す
import type { ReplayData } from "./data.ts";
import type { Purse } from "./prize.ts";
import { t as say } from "./words.ts";

const TPS = 20;

/** 7 つの線で描く数字。幅 10、高さ 18 */
const LINES = { a: "M2 1h6", b: "M9 2v6", c: "M9 10v6", d: "M2 17h6", e: "M1 10v6", f: "M1 2v6", g: "M2 9h6" };
const DIGITS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
/** 「01:35」のような時刻の線。1 文字ずつ右へずらしていく */
const digital = (text: string) => {
  let x = 0;
  let d = "";
  for (const c of text) {
    const lines = c === ":" ? ["M1 5.5h0", "M1 12.5h0"] : [...DIGITS[Number(c)]!].map((k) => LINES[k as keyof typeof LINES]);
    d += lines.map((l) => l.replace(/^M(\d+)/, (_, at: string) => `M${Number(at) + x}`)).join("");
    x += c === ":" ? 5.5 : 13.5;
  }
  return d;
};

export class Board {
  readonly #root: HTMLElement;
  readonly #time: SVGPathElement[];
  readonly #others: HTMLElement;
  readonly #main: HTMLElement;
  readonly #data: ReplayData;
  readonly #purse: Purse | undefined;
  readonly #face: (player: number) => HTMLElement;
  #shown = "";
  #clock = "";
  #lines: { player: number; line: HTMLElement; amount: HTMLElement }[] = [];

  /** face は、その人の顔の絵を作る */
  constructor(root: HTMLElement, data: ReplayData, purse: Purse | undefined, face: (player: number) => HTMLElement) {
    this.#root = root;
    this.#time = [...root.querySelectorAll<SVGPathElement>("svg path")];
    this.#others = root.querySelector<HTMLElement>(".rp-others")!;
    this.#main = root.querySelector<HTMLElement>(".rp-main")!;
    this.#data = data;
    this.#purse = purse;
    this.#face = face;
  }

  /** ゲームの始まりからの秒数。始まる前は undefined、終わったあとは終わりのまま */
  #seconds(t: number): number | undefined {
    const { games, slot, slots } = this.#data;
    // ゲームのあとの録画だけが残っている回
    if (slot !== undefined) return (slot * slots!) / TPS;
    const game = games.findLast((g) => t >= g.start);
    return game && Math.floor((Math.min(t, game.end) - game.start) / TPS);
  }

  /** cast は写している人 (players の番号)。はじめの人を主役として、時間の下に出す */
  update(t: number, cast: readonly number[], isOni: (player: number) => boolean) {
    const seconds = this.#seconds(t);
    this.#root.hidden = seconds === undefined;
    if (seconds === undefined) return;
    const clock = [seconds / 60, seconds % 60].map((v) => String(Math.floor(v)).padStart(2, "0")).join(":");
    if (clock !== this.#clock) {
      this.#clock = clock;
      for (const path of this.#time) path.setAttribute("d", digital(clock));
    }
    const purse = this.#purse;
    const people = purse ? cast.filter((p) => purse.amounts[p]) : [];
    if (people.join() !== this.#shown) {
      this.#shown = people.join();
      this.#lines = people.map((player) => {
        const line = document.createElement("span");
        line.className = "rp-purse";
        const amount = document.createElement("b");
        const unit = document.createElement("i");
        if (purse!.unit === "prize") unit.className = "rp-acorn";
        else unit.textContent = say("秒", "s", "s");
        line.append(this.#face(player), amount, unit);
        return { player, line, amount };
      });
      const [first, ...others] = this.#lines;
      this.#main.replaceChildren(...(first ? [first.line] : []));
      this.#others.replaceChildren(...others.map((o) => o.line));
    }
    for (const { player, line, amount } of this.#lines) {
      const text = String(purse!.amounts[player]!(t)).padStart(3, "0");
      if (amount.textContent !== text) amount.textContent = text;
      line.classList.toggle("is-oni", isOni(player));
    }
  }
}
