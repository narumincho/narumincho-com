// 自動カメラのタイムライン。カットの切り替わりを拡大して流し、参加者の行には注目している時間を印す
import type { ReplayData, Shot } from "./data.ts";
import type { Playback } from "./playback.ts";
import type { Row } from "./table.ts";
import { $, closestOf, el, firstChildOf, time } from "./tools.ts";
import { t as inLang } from "./words.ts";

/** カットの帯の、1 tick の幅 (px) */
const TICK = 1.6;

export class Reel {
  readonly #data: ReplayData;
  readonly #rows: ReadonlyArray<Row>;
  readonly #playback: Playback;
  readonly #face: (player: number) => HTMLElement;
  readonly #root = $("reel");
  readonly #view = $("reel-view");
  readonly #strip = firstChildOf(this.#view);
  /** カットごとの、帯と行の印 */
  #marks: ReadonlyArray<ReadonlyArray<HTMLElement>> | undefined;
  /** いまのカットとして印を付けているもの */
  #marked = -1;

  constructor(data: ReplayData, rows: ReadonlyArray<Row>, playback: Playback, face: (player: number) => HTMLElement) {
    this.#data = data;
    this.#rows = rows;
    this.#playback = playback;
    this.#face = face;
    this.#strip.addEventListener("click", (e) => {
      const cut = closestOf(e, "[data-at]");
      if (cut) playback.t = Number(cut.dataset.at);
    });
  }

  #make(shots: ReadonlyArray<Shot>): ReadonlyArray<ReadonlyArray<HTMLElement>> {
    const { end } = this.#playback;
    this.#strip.style.width = `${end * TICK}px`;
    return shots.map(({ a, b, who = "", cast = [] }, i) => {
      const title = `${inLang("カット", "Cut", "Sceno")} ${i + 1}  ${time(a)}〜${time(b)}  ${who}`;
      const cut = el("div", "rp-cut");
      cut.style.left = `${a * TICK}px`;
      cut.style.width = `${(b - a) * TICK}px`;
      cut.title = title;
      cut.dataset.at = String(a);
      cut.append(...cast.slice(0, 3).map(this.#face));
      cut.append(el("span", "", who));
      this.#strip.append(cut);
      // 録画と時間を合わせられない表には、印を付けられない
      if (this.#data.slot !== undefined) return [cut];
      return [cut, ...cast.flatMap((p, n) => {
        const lane = this.#rows.find((r) => r.player === p)?.lane;
        if (!lane) return [];
        const s = el("span", n === 0 ? "rp-watch" : "rp-watch is-sub");
        s.style.left = this.#playback.percent(a);
        s.style.width = `${((b - a) / end) * 100}%`;
        s.title = title;
        lane.append(s);
        return [s];
      })];
    });
  }

  /** カットが替わったときや、自動カメラを始めたりやめたりしたときの、印の更新。cut はいまのカットの番号 */
  update(cuts: ReadonlyArray<Shot> | undefined, cut: number) {
    // 動画のカメラのカットには、名前 (who) がない
    const auto = cuts?.[0]?.who !== undefined;
    if (auto) this.#marks ??= this.#make(cuts!);
    this.#root.hidden = !auto;
    $("stage").classList.toggle("has-reel", auto);
    $("table").closest(".rp-table")!.classList.toggle("is-auto", auto);
    const now = auto ? cut : -1;
    if (this.#marked !== now) {
      for (const e of this.#marks?.[this.#marked] ?? []) e.classList.remove("is-now");
      for (const e of this.#marks?.[now] ?? []) e.classList.add("is-now");
      this.#marked = now;
    }
    const cast = cuts?.[now]?.cast ?? [];
    for (const r of this.#rows) r.tr.classList.toggle("is-watched", cast.includes(r.player));
  }

  /** いまの時刻のところまで流す */
  scroll(t: number) {
    if (!this.#root.hidden) this.#view.scrollLeft = t * TICK;
  }
}
