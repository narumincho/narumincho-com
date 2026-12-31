// 右下の表示 (第1回の動画と同じ形)。ゲームの経過時間と、写している人の顔と賞金を出す。賞金がない回は、逃げていた秒数を出す。
// 頂上をめざす競争では、写している人が登り始めてからの時間と、着いたあとの賞金を出す
import type { ReplayData } from "./data.ts";
import type { Purse } from "./prize.ts";
import type { Lap } from "./race.ts";
import { t as say } from "./words.ts";

const TPS = 20;

const clockOf = (seconds: number) => [seconds / 60, seconds % 60].map((v) => String(Math.floor(v)).padStart(2, "0")).join(":");

/** 7 つの線で描く数字。幅 10、高さ 18 */
const LINES: Readonly<Record<string, string>> = { a: "M2 1h6", b: "M9 2v6", c: "M9 10v6", d: "M2 17h6", e: "M1 10v6", f: "M1 2v6", g: "M2 9h6" };
const DIGITS: ReadonlyArray<string> = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
/** 「01:35」のような時刻の線。1 文字ずつ右へずらしていく */
const digital = (text: string) => {
  let x = 0;
  let d = "";
  for (const c of text) {
    const lines = c === ":" ? ["M1 5.5h0", "M1 12.5h0"] : [...DIGITS[Number(c)]!].map((k) => LINES[k]!);
    d += lines.map((l) => l.replace(/^M(\d+)/, (_, at: string) => `M${Number(at) + x}`)).join("");
    x += c === ":" ? 5.5 : 13.5;
  }
  return d;
};

export class Board {
  readonly #root: HTMLElement;
  readonly #time: ReadonlyArray<SVGPathElement>;
  readonly #others: HTMLElement;
  readonly #main: HTMLElement;
  readonly #data: ReplayData;
  readonly #purse: Purse | undefined;
  readonly #laps: ReadonlyArray<(t: number) => Lap | undefined> | undefined;
  readonly #face: (player: number) => HTMLElement;
  #shown = "";
  #clock = "";
  #lines: ReadonlyArray<{ player: number; line: HTMLElement; amount: HTMLElement }> = [];

  /** face は、その人の顔の絵を作る */
  constructor(root: HTMLElement, data: ReplayData, purse: Purse | undefined, laps: ReadonlyArray<(t: number) => Lap | undefined> | undefined, face: (player: number) => HTMLElement) {
    this.#root = root;
    this.#time = [...root.querySelectorAll<SVGPathElement>("svg path")];
    this.#others = root.querySelector<HTMLElement>(".rp-others")!;
    this.#main = root.querySelector<HTMLElement>(".rp-main")!;
    this.#data = data;
    this.#purse = purse;
    this.#laps = laps;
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

  #setClock(clock: string) {
    if (clock === this.#clock) return;
    this.#clock = clock;
    for (const path of this.#time) path.setAttribute("d", digital(clock));
  }

  /** 競争のとき。人ごとに登り始めた時刻が違うので、時間も人ごとに出す。だれの記録もなければ、何も出さない */
  #race(t: number, cast: ReadonlyArray<number>) {
    const people = cast.flatMap((player) => {
      const lap = this.#laps![player]?.(t);
      return lap ? [{ player, ...lap }] : [];
    });
    this.#root.hidden = people.length === 0;
    if (!people[0]) return;
    this.#setClock(clockOf(people[0].seconds));
    const shown = people.map((p, i) => `${p.player} ${p.prize ?? ""} ${i && p.seconds}`).join();
    if (shown === this.#shown) return;
    this.#shown = shown;
    const [first, ...others] = people.map(({ player, seconds, prize }, i) => {
      const line = document.createElement("span");
      line.className = "rp-purse";
      line.append(this.#face(player));
      const add = (text: string) => line.appendChild(document.createElement("b")).append(text);
      // 主役の時間は、上に大きく出ている
      if (i) add(clockOf(seconds));
      else if (prize !== undefined) {
        add(String(prize));
        line.appendChild(document.createElement("i")).className = "rp-acorn";
      }
      return line;
    });
    this.#main.replaceChildren(first!);
    this.#others.replaceChildren(...others);
  }

  /** cast は写している人 (players の番号)。はじめの人を主役として、時間の下に出す */
  update(t: number, cast: ReadonlyArray<number>, isOni: (player: number) => boolean) {
    if (this.#laps) {
      this.#race(t, cast);
      return;
    }
    const seconds = this.#seconds(t);
    this.#root.hidden = seconds === undefined;
    if (seconds === undefined) return;
    this.#setClock(clockOf(seconds));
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
