// キーボード・画面の上のスティック・3D 表示のドラッグでの操作
import type { Camera, Move } from "./camera.ts";
import type { FullScreen } from "./fullscreen.ts";
import type { Playback } from "./playback.ts";
import { $ } from "./tools.ts";

/** 自由カメラを動かすキー */
const FLY = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyQ"];

/** キーで動かすもの */
interface Parts {
  camera: Camera;
  playback: Playback;
  full: FullScreen;
  /** 発光表示を切り替える */
  toggleGlow: () => void;
  toggleSound: () => void;
  /** 表の n 番目の行 (0 から) の人の視点にする */
  selectRow: (n: number) => void;
}

export class Controls {
  readonly #parts: Parts;
  /** 押しているキー */
  readonly #held = new Set<string>();
  readonly #stick = { forward: 0, side: 0, up: 0 };
  /** W を続けて 2 回押したので、速く進む */
  #sprint = false;
  #lastW = 0;

  constructor(parts: Parts) {
    this.#parts = parts;
    if (matchMedia("(pointer: coarse)").matches) $("stage").classList.add("is-touch");
    this.#listenKeys();
    this.#listenStick();
    this.#listenCanvas();
  }

  /** 自由カメラを動かす向き */
  get move(): Move {
    const held = this.#held;
    const stick = this.#stick;
    return {
      forward: Number(held.has("KeyW")) - Number(held.has("KeyS")) || stick.forward,
      side: Number(held.has("KeyD")) - Number(held.has("KeyA")) || stick.side,
      up: Number(held.has("KeyE") || held.has("Space")) - Number(held.has("KeyQ") || held.has("ShiftLeft") || held.has("ShiftRight")) || stick.up,
      fast: held.has("ControlLeft") || held.has("ControlRight") || (this.#sprint && held.has("KeyW")),
    };
  }

  #listenKeys() {
    addEventListener("keyup", (e) => {
      this.#held.delete(e.code);
      if (e.code === "KeyW") this.#sprint = false;
    });
    addEventListener("blur", () => {
      this.#held.clear();
      this.#sprint = false;
    });
    addEventListener("keydown", (e) => {
      this.#parts.full.wake();
      this.#press(e);
    });
  }
  #press(e: KeyboardEvent) {
    const { camera, playback, full, toggleGlow, toggleSound, selectRow } = this.#parts;
    const held = this.#held;
    const target = e.target as HTMLElement;
    // 速さなどを選んだあとでも効くように、入力欄にいるかどうかは見ない。Ctrl や Shift と一緒なら、ブラウザの再読み込みに任せる
    if (e.code === "F5" && !e.ctrlKey && !e.shiftKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) camera.cyclePerspective();
      return;
    }
    if (e.metaKey || e.altKey || target.closest("input:not([type=range]), textarea, select")) return;
    if (e.code.startsWith("Control")) return void held.add(e.code);
    if (e.ctrlKey && !camera.fly) return;
    if (camera.fly && (e.code === "Space" || e.code.startsWith("Shift"))) {
      held.add(e.code);
      e.preventDefault();
    } else if (FLY.includes(e.code)) {
      if (e.code === "KeyW" && !e.repeat) {
        const now = performance.now();
        this.#sprint = now - this.#lastW < 300;
        this.#lastW = now;
      }
      held.add(e.code);
      camera.startFly();
      e.preventDefault();
    } else if (e.code === "KeyK" || e.code === "KeyP" || (e.code === "Space" && !target.closest("button, a, summary"))) {
      e.preventDefault();
      // 押しっぱなしで切り替わり続けないようにする
      if (!e.repeat) playback.toggle();
    } else if (e.code === "KeyJ") playback.skip(-10);
    else if (e.code === "KeyL") playback.skip(10);
    else if (e.code === "KeyF") {
      if (!e.repeat) full.toggle();
    } else if (e.code === "KeyG") {
      if (!e.repeat) toggleGlow();
    } else if (e.code === "KeyM") {
      if (!e.repeat) toggleSound();
    } else if (e.key === "Escape" && full.on) full.on = false;
    else if (target.closest("input")) return;
    else if (e.key === "ArrowRight") playback.skip(5);
    else if (e.key === "ArrowLeft") playback.skip(-5);
    else if (e.key === "0") camera.select(-1);
    else if (/^[1-9]$/.test(e.key)) selectRow(Number(e.key) - 1);
  }

  /** スマホで、自由カメラを動かすスティックと、上下のボタン */
  #listenStick() {
    const { camera } = this.#parts;
    const stick = this.#stick;
    const pad = $("stick");
    const knob = pad.firstElementChild as HTMLElement;
    let id: number | undefined;
    const set = (e: PointerEvent) => {
      const b = pad.getBoundingClientRect();
      const r = b.width / 2;
      let [x, y] = [(e.clientX - b.left - r) / r, (e.clientY - b.top - r) / r];
      const m = Math.max(1, Math.hypot(x, y));
      [x, y] = [x / m, y / m];
      knob.style.transform = `translate(${x * r * 0.6}px, ${y * r * 0.6}px)`;
      stick.side = Math.abs(x) < 0.12 ? 0 : x;
      stick.forward = Math.abs(y) < 0.12 ? 0 : -y;
    };
    const end = () => {
      id = undefined;
      stick.forward = stick.side = 0;
      knob.style.transform = "";
    };
    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      id = e.pointerId;
      pad.setPointerCapture(id);
      camera.startFly();
      set(e);
    });
    pad.addEventListener("pointermove", (e) => e.pointerId === id && set(e));
    pad.addEventListener("pointerup", end);
    pad.addEventListener("pointercancel", end);
    for (const [name, v] of [["up", 1], ["down", -1]] as const) {
      const b = $(name);
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        camera.startFly();
        stick.up = v;
      });
      for (const type of ["pointerup", "pointercancel"]) b.addEventListener(type, () => { stick.up = 0; });
      b.addEventListener("contextmenu", (e) => e.preventDefault());
    }
  }

  /** 3D 表示のドラッグ・2 本の指・ホイール */
  #listenCanvas() {
    const { camera, full } = this.#parts;
    const canvas = $("canvas");
    const pointers = new Map<number, { x: number; y: number; pan: boolean; moved: number }>();
    /** 2 本の指の間の長さ。まだ測っていなければ 0 */
    let pinch = 0;
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") $("stage").classList.add("is-touch");
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, moved: 0 });
    });
    for (const type of ["pointerup", "pointercancel"] as const) {
      canvas.addEventListener(type, (e) => {
        pointers.delete(e.pointerId);
        pinch = 0;
      });
    }
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointermove", (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
      if (dx === 0 && dy === 0) return;
      [p.x, p.y] = [e.clientX, e.clientY];
      p.moved += Math.hypot(dx, dy);
      // 押しただけのときの小さなずれでは、人の視点やカット割りをやめない
      if ((camera.view >= 0 || camera.cuts) && p.moved < 5) return;
      if (camera.cuts) camera.startFly();
      const person = camera.view >= 0;
      const [a, b] = [...pointers.values()];
      if (a && b && !camera.fly && (person || pointers.size === 2)) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) camera.zoom(pinch / d);
        pinch = d;
        if (!person) camera.pan(dx / 2, dy / 2);
      } else if (p.pan && !camera.fly && !person) camera.pan(dx, dy);
      else camera.turn(dx, dy);
    });
    canvas.addEventListener("wheel", (e) => {
      // 誰かの視点のときは、ページをスクロールできるようにしておく (全画面ならカメラの遠さを変える)
      if (!full.on && (camera.view >= 0 || camera.cuts)) return;
      e.preventDefault();
      camera.wheel(e.deltaY);
    }, { passive: false });
  }
}
