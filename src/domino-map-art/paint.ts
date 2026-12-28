// ページの中で絵とマスクを直すときの、塗り方。どれも cells を書きかえる
import { sideOf } from "./color.ts";

export interface Point {
  readonly x: number;
  readonly z: number;
}

const dot = (cells: Uint8Array, { x, z }: Point, size: number, value: number): void => {
  const side = sideOf(cells);
  // 偶数の太さでは、指しているマスの右下に 1 マス多くなる
  const from = -Math.floor((size - 1) / 2);
  for (let dz = from; dz < from + size; dz++) {
    for (let dx = from; dx < from + size; dx++) {
      const [X, Z] = [x + dx, z + dz];
      if (X >= 0 && Z >= 0 && X < side && Z < side) cells[Z * side + X] = value;
    }
  }
};

/** a から b まで、すき間なく塗る */
export const drawLine = (cells: Uint8Array, a: Point, b: Point, size: number, value: number): void => {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z));
  for (let n = 0; n <= steps; n++) {
    const k = steps === 0 ? 0 : n / steps;
    dot(cells, { x: Math.round(a.x + (b.x - a.x) * k), z: Math.round(a.z + (b.z - a.z) * k) }, size, value);
  }
};

/** a と b を角にした四角の中を塗る */
export const drawBox = (cells: Uint8Array, a: Point, b: Point, value: number): void => {
  const side = sideOf(cells);
  for (let z = Math.max(0, Math.min(a.z, b.z)); z <= Math.min(side - 1, Math.max(a.z, b.z)); z++) {
    for (let x = Math.max(0, Math.min(a.x, b.x)); x <= Math.min(side - 1, Math.max(a.x, b.x)); x++) cells[z * side + x] = value;
  }
};

/** つながっている同じ値のマスを塗る。ななめは、つながっていないことにする */
export const fillArea = (cells: Uint8Array, { x, z }: Point, value: number): void => {
  const side = sideOf(cells);
  if (x < 0 || z < 0 || x >= side || z >= side) return;
  const old = cells[z * side + x]!;
  if (old === value) return;
  const queue = [z * side + x];
  cells[queue[0]!] = value;
  const visit = (to: number) => {
    if (cells[to] !== old) return;
    cells[to] = value;
    queue.push(to);
  };
  for (const i of queue) {
    if (i % side > 0) visit(i - 1);
    if (i % side < side - 1) visit(i + 1);
    if (i >= side) visit(i - side);
    if (i < cells.length - side) visit(i + side);
  }
};

/** 元に戻せる回数 */
const LIMIT = 200;

/** 元に戻すと、やり直すための記録 */
export class History {
  #past: Uint8Array[] = [];
  #future: Uint8Array[] = [];

  /** @param first 直しかけの絵から始めるときの、直す前の絵 */
  constructor(first?: Uint8Array) {
    if (first) this.#past.push(first.slice());
  }

  get canUndo(): boolean {
    return this.#past.length > 0;
  }
  get canRedo(): boolean {
    return this.#future.length > 0;
  }

  /** 塗る前の絵と、塗ったあとの絵。変わっていなければ、何も記録しない */
  record(before: Uint8Array, after: Uint8Array): void {
    if (before.every((value, i) => value === after[i])) return;
    this.#past.push(before.slice());
    if (this.#past.length > LIMIT) this.#past.shift();
    this.#future = [];
  }
  undo(now: Uint8Array): Uint8Array {
    const to = this.#past.pop();
    if (!to) return now;
    this.#future.push(now.slice());
    return to;
  }
  redo(now: Uint8Array): Uint8Array {
    const to = this.#future.pop();
    if (!to) return now;
    this.#past.push(now.slice());
    return to;
  }
}
