// 音のボタン・音量・曲の版。どれも第1回には無い
import { versionOf } from "./music/list.ts";
import type { Sound } from "./sound.ts";
import { find } from "./tools.ts";

export class Volume {
  readonly #button = find<HTMLButtonElement>("sound");
  readonly #volume = find<HTMLInputElement>("volume");
  readonly #version = find<HTMLSelectElement>("version");
  /** 曲と効果音。カット割りと一緒に読み込むまでは無い */
  #sound: Sound | undefined;

  constructor() {
    this.#button?.addEventListener("click", () => this.toggle());
    this.#volume?.addEventListener("input", () => {
      if (!this.#sound) return;
      [this.#sound.volume, this.#sound.on] = [Number(this.#volume!.value) / 100, true];
      this.#show();
    });
    this.#version?.addEventListener("change", () => {
      const version = versionOf(this.#version!.value);
      if (this.#sound && version) this.#sound.version = version;
      // 選んだあともキーで操作できるようにする
      this.#version!.blur();
    });
  }

  get sound(): Sound | undefined { return this.#sound; }
  set sound(v: Sound) {
    this.#sound = v;
    this.#show();
  }

  /** 鳴らす・消すを切り替える */
  toggle() {
    const sound = this.#sound;
    if (!sound) return;
    if (sound.volume === 0) [sound.volume, sound.on] = [0.8, true];
    else sound.on = !sound.on;
    this.#show();
  }

  #show() {
    const sound = this.#sound;
    if (!sound || !this.#button || !this.#volume) return;
    const on = sound.on && sound.volume > 0;
    this.#button.textContent = on ? "🔊" : "🔇";
    this.#button.setAttribute("aria-pressed", String(on));
    this.#volume.value = String(Math.round(sound.volume * 100));
    if (this.#version) this.#version.value = sound.version;
  }
}
