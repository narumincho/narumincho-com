// 再生しているあいだ、触っていなくてもスマホの画面が消えないようにする (Screen Wake Lock)
export class Awake {
  #wanted = false;
  #lock: WakeLockSentinel | undefined;
  #busy = false;

  constructor() {
    // ほかのタブやアプリに移ると、ブラウザが勝手にやめるので、戻ってきたら頼み直す
    document.addEventListener("visibilitychange", () => void this.#update());
  }

  /** 画面をつけたままにするか */
  set wanted(v: boolean) {
    this.#wanted = v;
    void this.#update();
  }

  async #update() {
    // 使えないブラウザでは、何もしない
    if (this.#busy || !("wakeLock" in navigator)) return;
    this.#busy = true;
    try {
      // 頼んでいるあいだに再生や停止が押されることがあるので、合うまでくり返す
      for (;;) {
        const need = this.#wanted && document.visibilityState === "visible";
        const held = this.#lock?.released === false;
        if (need === held) break;
        if (need) this.#lock = await navigator.wakeLock.request("screen");
        else await this.#lock?.release();
      }
    } catch {
      // 電池が少ないときなどは断られる。そのときは、端末の設定のとおりに消える
    } finally {
      this.#busy = false;
    }
  }
}
