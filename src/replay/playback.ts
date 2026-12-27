// 再生位置と、再生・停止・速さの操作。画面のほかの部品は、ここの t に合わせて動く
import { Awake } from "./awake.ts";
import type { Clock } from "./film.ts";
import { $, clamp, time, TPS } from "./tools.ts";
import { t as inLang } from "./words.ts";

export class Playback implements Clock {
  /** 録画の終わり [tick] */
  readonly end: number;
  readonly #changed: (playing: boolean) => void;
  readonly #play = $<HTMLButtonElement>("play");
  readonly #seek = $<HTMLInputElement>("seek");
  readonly #select = $<HTMLSelectElement>("speed");
  readonly #awake = new Awake();
  #t: number;
  #playing = false;
  #speed = 1;

  /** changed は、再生か停止をしたときに呼ぶ */
  constructor(end: number, t: number, changed: (playing: boolean) => void) {
    this.end = end;
    this.#t = clamp(t, 0, end);
    this.#changed = changed;
    this.#seek.max = String(end);
    $("total").textContent = time(end);
    this.#play.addEventListener("click", () => this.toggle());
    this.#seek.addEventListener("input", () => { this.t = Number(this.#seek.value); });
    this.#select.addEventListener("change", () => {
      this.#speed = Number(this.#select.value);
      // 選んだあともキーで操作できるようにする
      this.#select.blur();
    });
    $("back").addEventListener("click", () => this.skip(-10));
    $("forward").addEventListener("click", () => this.skip(10));
  }

  /** 録画の時刻 [tick]。録画の外へは出ない */
  get t(): number { return this.#t; }
  set t(v: number) { this.#t = clamp(v, 0, this.end); }
  get speed(): number { return this.#speed; }
  set speed(v: number) {
    this.#speed = v;
    this.#select.value = String(v);
  }
  get playing(): boolean { return this.#playing; }

  setPlaying(v: boolean) {
    this.#playing = v;
    this.#awake.wanted = v;
    this.#play.textContent = v ? `❚❚ ${inLang("停止", "Pause", "Paŭzi")}` : `▶ ${inLang("再生", "Play", "Ludi")}`;
    if (v && this.#t >= this.end) this.#t = 0;
    this.#changed(v);
  }
  toggle() { this.setPlaying(!this.#playing); }
  skip(seconds: number) { this.t += seconds * TPS; }
  /** 再生中なら時刻を進めて、終わりまで来たら止める */
  advance(ticks: number) {
    if (!this.#playing) return;
    this.t += ticks;
    if (this.#t >= this.end) this.setPlaying(false);
  }

  /** その時刻の、再生位置のバーの中での場所 */
  percent(tick: number): string { return `${((clamp(tick, 0, this.end) / this.end) * 100).toFixed(3)}%`; }
  /** いまの時刻をバーと時計に出す */
  show() {
    this.#seek.value = String(Math.floor(this.#t));
    this.#seek.setAttribute("aria-valuetext", time(this.#t));
    $("now").textContent = time(this.#t);
  }
}
