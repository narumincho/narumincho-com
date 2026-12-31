// 見せ場 (鬼がタッチしたときと、見つけたとき。試合では、得点したとき。競争では、頂上に着いたとき)。再生位置に印を付け、少し前へ飛べるようにする
import type { Change } from "./changes.ts";
import type { Match, ReplayData, Score } from "./data.ts";
import type { Playback } from "./playback.ts";
import { TEAMS } from "./scoreboard.ts";
import { $, clamp, el, root, TPS } from "./tools.ts";
import { t as inLang } from "./words.ts";

/** 見せ場の、どれだけ前へ飛ぶか */
const LEAD = 3 * TPS;

interface Scene {
  at: number;
  kind: "touch" | "find" | "red" | "blue" | "arrive";
  /** 鬼。だれがタッチしたか分からなければ -1。得点では得点した人、頂上に着いたときは着いた人 */
  oni: number;
}

export class Highlights {
  readonly #data: ReplayData;
  readonly #versus: ReadonlyArray<Match>;
  readonly #changes: ReadonlyArray<Change>;
  readonly #playback: Playback;
  readonly #arrived: (oni: number) => void;
  readonly #previous = $<HTMLButtonElement>("previous-scene");
  readonly #next = $<HTMLButtonElement>("next-scene");
  #scenes: Scene[] = [];

  /** changes は鬼の交代。arrived は、見せ場へ飛んだあとに、その鬼の番号で呼ぶ */
  constructor(data: ReplayData, versus: ReadonlyArray<Match>, changes: ReadonlyArray<Change>, playback: Playback, arrived: (oni: number) => void) {
    this.#data = data;
    this.#versus = versus;
    this.#changes = changes;
    this.#playback = playback;
    this.#arrived = arrived;
    if (versus.length) {
      this.#previous.title = inLang("前の得点の、少し前へ戻る", "Back to just before the previous goal", "Reen al iom antaŭ la antaŭa poento");
      this.#next.title = inLang("次の得点の、少し前へ進む", "Forward to just before the next goal", "Antaŭen al iom antaŭ la sekva poento");
    }
    if (data.arrivals) {
      this.#previous.title = inLang("前にだれかが頂上に着いたところの、少し前へ戻る", "Back to just before the previous arrival at the top", "Reen al iom antaŭ la antaŭa alveno al la supro");
      this.#next.title = inLang("次にだれかが頂上に着くところの、少し前へ進む", "Forward to just before the next arrival at the top", "Antaŭen al iom antaŭ la sekva alveno al la supro");
    }
    this.#previous.addEventListener("click", () => this.#to(this.#before()));
    this.#next.addEventListener("click", () => this.#to(this.#after()));
    this.load([]);
  }

  /** 発見は、カット割りと一緒に読み込んだあとで足す */
  load(finds: Score["finds"]) {
    const all: ReadonlyArray<Scene> = [
      ...this.#changes.map(({ at, by }): Scene => ({ at, kind: "touch", oni: by })),
      ...(this.#data.arrivals ?? []).map(([at, who]): Scene => ({ at, kind: "arrive", oni: who })),
      ...finds.map(([at, oni]): Scene => ({ at, kind: "find", oni })),
      ...this.#versus.flatMap((m) => m.goals.filter((g) => g.at <= m.end).map(({ jump, team, by }): Scene => ({ at: jump, kind: TEAMS[team].kind, oni: by[0] ?? -1 }))),
    ].sort((a, b) => a.at - b.at);
    const { end } = this.#playback;
    const place = (className: string, a: number, b?: number) => {
      const e = el("i", className);
      e.style.left = this.#playback.percent(a);
      if (b !== undefined) e.style.width = `${((clamp(b, 0, end) - clamp(a, 0, end)) / end) * 100}%`;
      return e;
    };
    $("marks").replaceChildren(...this.#data.games.map((g) => place("rp-game", g.start, g.end)), ...all.map((e) => place(`rp-mark-${e.kind}`, e.at)));
    for (const kind of ["touch", "find"]) root.querySelector<HTMLElement>(`[data-legend=mark-${kind}]`)!.hidden = !all.some((e) => e.kind === kind);
    // 見つけてすぐタッチしたときのように続いているものは、はじめの 1 つにまとめる
    this.#scenes = [];
    for (const e of all) if (e.at - (this.#scenes.at(-1)?.at ?? Number.NEGATIVE_INFINITY) > 6 * TPS) this.#scenes.push(e);
    this.#previous.hidden = this.#next.hidden = this.#scenes.length === 0;
  }

  /** 前と次の見せ場。少し前へ飛ぶので、その分もずらして探す */
  #before() { return this.#scenes.findLast((e) => e.at - LEAD < this.#playback.t - 2 * TPS); }
  #after() { return this.#scenes.find((e) => e.at - LEAD > this.#playback.t + 5); }
  #to(e: Scene | undefined) {
    if (!e) return;
    this.#playback.t = e.at - LEAD;
    this.#arrived(e.oni);
  }

  /** いまの時刻から、前や次へ飛べるかを出す */
  update() {
    this.#previous.disabled = !this.#before();
    this.#next.disabled = !this.#after();
  }
}
