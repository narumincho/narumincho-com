// 全画面。3D 表示の上に操作のバーを重ね、再生中に触らずにいたら隠す
import type { Playback } from "./playback.ts";
import { $ } from "./tools.ts";
import { t as inLang } from "./words.ts";

const ENTER = inLang("全画面", "Full screen", "Tuta ekrano");
const LEAVE = inLang("全画面をやめる", "Leave full screen", "Forlasi la tutan ekranon");

export class FullScreen {
  readonly #screen = $("screen");
  readonly #button = $<HTMLButtonElement>("fullscreen");
  readonly #playback: Playback;
  /** マウスがバーの上にある */
  #overBar = false;
  #idle = 0;

  constructor(playback: Playback) {
    this.#playback = playback;
    this.#button.addEventListener("click", () => this.toggle());
    document.addEventListener("fullscreenchange", () => {
      if (!document.fullscreenElement) this.on = false;
    });
    for (const type of ["pointermove", "pointerdown"]) this.#screen.addEventListener(type, () => this.wake());
    const controls = $("controls");
    controls.addEventListener("pointerenter", (e) => { this.#overBar = e.pointerType === "mouse"; });
    controls.addEventListener("pointerleave", () => { this.#overBar = false; });
    new ResizeObserver(() => this.#screen.style.setProperty("--bar", `${controls.offsetHeight}px`)).observe(controls);
  }

  get on(): boolean { return this.#screen.classList.contains("is-full"); }
  set on(on: boolean) {
    if (this.on === on) return;
    this.#screen.classList.toggle("is-full", on);
    document.documentElement.classList.toggle("rp-lock", on);
    this.#button.textContent = on ? "✕" : "⛶";
    this.#button.title = `${on ? LEAVE : ENTER} (F)`;
    this.#button.setAttribute("aria-label", on ? LEAVE : ENTER);
    if (!on && document.fullscreenElement) void document.exitFullscreen();
    this.wake();
  }

  toggle() {
    this.on = !this.on;
    // 使えない端末 (iPhone など) では、画面いっぱいに広げるだけにする
    if (this.on) this.#screen.requestFullscreen?.().catch(() => {});
  }

  /** 触ったので、バーを出す。そのまま触らずにいたら隠す */
  wake() {
    this.#screen.classList.remove("is-idle");
    clearTimeout(this.#idle);
    if (!this.on) return;
    this.#idle = window.setTimeout(() => {
      if (!this.#playback.playing || this.#overBar || document.activeElement?.closest(".rp-controls select")) this.wake();
      else this.#screen.classList.add("is-idle");
    }, 3000);
  }
}
