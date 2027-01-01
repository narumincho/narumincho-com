// キーボード・画面の上のスティック・ドラッグでの操作
/** 動く向き。それぞれ -1〜1 */
export interface Move {
  forward: number;
  side: number;
  up: number;
  fast: boolean;
}

const KEYS: ReadonlySet<string> = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyQ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight", "ControlLeft"]);
const FORWARD: ReadonlySet<string> = new Set(["KeyW", "ArrowUp"]);
/** 続けて 2 回押したと見なす間隔 [ミリ秒]。隠れ鬼のリプレイの自由カメラと同じ */
const TWICE = 300;

export class Input {
  onDrag: (dx: number, dy: number, pan: boolean) => void = () => {};
  onZoom: (ratio: number) => void = () => {};
  /** 動かさずに押した */
  onTap: (x: number, y: number) => void = () => {};
  readonly #held = new Set<string>();
  readonly #stick = { forward: 0, side: 0, up: 0 };
  /** 続けて 2 回押して、そのまま押している前に進むキー。あいだは速く進む。Ctrl は、W と一緒に押すとタブを閉じるブラウザがある */
  #sprint = "";
  #last = { code: "", time: 0 };

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.#listenKeys(root);
    this.#listenCanvas(canvas);
    const pad = root.querySelector<HTMLElement>("[data-l=stick]");
    if (pad) this.#listenStick(pad);
    for (const [name, v] of [["up", 1], ["down", -1]] as const) {
      const b = root.querySelector<HTMLElement>(`[data-l=${name}]`);
      b?.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.#stick.up = v;
      });
      for (const type of ["pointerup", "pointercancel"]) b?.addEventListener(type, () => { this.#stick.up = 0; });
      b?.addEventListener("contextmenu", (e) => e.preventDefault());
    }
  }

  get move(): Move {
    const on = (...keys: ReadonlyArray<string>) => Number(keys.some((key) => this.#held.has(key)));
    return {
      forward: on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown") || this.#stick.forward,
      side: on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft") || this.#stick.side,
      up: on("KeyE", "Space") - on("KeyQ", "ShiftLeft", "ShiftRight") || this.#stick.up,
      fast: on("ControlLeft", this.#sprint) === 1,
    };
  }

  #listenKeys(root: HTMLElement) {
    addEventListener("keyup", (e) => {
      this.#held.delete(e.code);
      if (e.code === this.#sprint) this.#sprint = "";
    });
    addEventListener("blur", () => {
      this.#held.clear();
      this.#sprint = "";
    });
    addEventListener("keydown", (e) => {
      if (!KEYS.has(e.code) || e.metaKey || e.altKey) return;
      // 見下ろしているあいだと、ボタンや検索の欄にいるときは、いつものキーの動きにする
      if (root.dataset.mode === "above" || (e.target instanceof Element && e.target.closest("input, textarea, select, dialog"))) return;
      if (e.code === "Space" && e.target instanceof Element && e.target.closest("button, a, summary")) return;
      if (FORWARD.has(e.code) && !e.repeat) {
        const time = performance.now();
        if (e.code === this.#last.code && time - this.#last.time < TWICE) this.#sprint = e.code;
        this.#last = { code: e.code, time };
      }
      this.#held.add(e.code);
      // Ctrl を押しながら進んでも、ページの保存などが動かないようにする
      e.preventDefault();
    });
  }

  #listenStick(pad: HTMLElement) {
    const knob = pad.querySelector<HTMLElement>("i");
    let id: number | undefined;
    const set = (e: PointerEvent) => {
      const box = pad.getBoundingClientRect();
      const r = box.width / 2;
      const [x, y] = [(e.clientX - box.left - r) / r, (e.clientY - box.top - r) / r];
      const m = Math.max(1, Math.hypot(x, y));
      if (knob) knob.style.transform = `translate(${(x / m) * r * 0.6}px, ${(y / m) * r * 0.6}px)`;
      this.#stick.side = Math.abs(x / m) < 0.12 ? 0 : x / m;
      this.#stick.forward = Math.abs(y / m) < 0.12 ? 0 : -y / m;
    };
    const end = () => {
      id = undefined;
      this.#stick.forward = this.#stick.side = 0;
      if (knob) knob.style.transform = "";
    };
    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      id = e.pointerId;
      pad.setPointerCapture(id);
      set(e);
    });
    pad.addEventListener("pointermove", (e) => {
      if (e.pointerId === id) set(e);
    });
    pad.addEventListener("pointerup", end);
    pad.addEventListener("pointercancel", end);
  }

  #listenCanvas(canvas: HTMLCanvasElement) {
    const pointers = new Map<number, { x: number; y: number; pan: boolean; moved: number }>();
    /** 2 本の指の間の長さ。まだ測っていなければ 0 */
    let pinch = 0;
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      // 2 本目の指が触れたら、どちらも押しただけとは見なさない
      for (const p of pointers.values()) p.moved = 99;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, moved: pointers.size ? 99 : 0 });
    });
    canvas.addEventListener("pointermove", (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
      [p.x, p.y] = [e.clientX, e.clientY];
      p.moved += Math.hypot(dx, dy);
      if (p.moved < 5) return;
      const [a, b] = [...pointers.values()];
      if (a && b) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) this.onZoom(pinch / d);
        pinch = d;
        this.onDrag(dx / 2, dy / 2, true);
      } else this.onDrag(dx, dy, p.pan);
    });
    canvas.addEventListener("pointerup", (e) => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      pinch = 0;
      if (p && p.moved < 5 && e.button === 0) this.onTap(e.clientX, e.clientY);
    });
    canvas.addEventListener("pointercancel", (e) => {
      pointers.delete(e.pointerId);
      pinch = 0;
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.onZoom(Math.exp(e.deltaY * 0.001));
    }, { passive: false });
  }
}
