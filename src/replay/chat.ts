// チャットの一覧。押すとその時刻へ移る。再生に合わせて、まだの行を薄くする
import type { ReplayData } from "./data.ts";
import type { Playback } from "./playback.ts";
import { $, button, el, time } from "./tools.ts";
import { t as inLang } from "./words.ts";

export class Chat {
  readonly #root = $("chat");
  readonly #data: ReplayData["chat"];
  readonly #lines: ReadonlyArray<HTMLElement>;
  #shown = -1;

  constructor(data: ReplayData["chat"], playback: Playback) {
    this.#data = data;
    this.#lines = data.map(([at, name, text]) => {
      const li = el("li");
      const b = button("", () => { playback.t = at; });
      const words = el("span");
      words.append(el("b", "", name), text);
      b.append(el("time", "", time(at)), words);
      li.append(b);
      return li;
    });
    this.#root.replaceChildren(...(this.#lines.length ? this.#lines : [el("li", "rp-empty", inLang("チャットはありません", "There is no chat", "Ne estas babilado"))]));
  }

  update(t: number) {
    let n = 0;
    while (n < this.#data.length && this.#data[n]![0] <= t) n++;
    if (n === this.#shown) return;
    this.#shown = n;
    this.#lines.forEach((li, i) => {
      li.classList.toggle("is-later", i >= n);
      li.classList.toggle("is-now", i === n - 1);
    });
    const now = this.#lines[Math.max(0, n - 1)];
    if (now) this.#root.scrollTop = Math.max(0, now.offsetTop - this.#root.clientHeight + now.offsetHeight + 8);
  }
}
