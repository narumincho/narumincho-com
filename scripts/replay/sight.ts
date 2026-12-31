// 見通しの判定。自動カメラ (director.ts) が、カメラから人が見えるかを調べるのに使う
import type { ReplayData } from "../../src/replay/data.ts";
import { boxOf, type World } from "../../src/replay/world.ts";

const EMPTY = 0;
const OPAQUE = 1;
const CLEAR = 2;
const BOX = 3;
const THIN = 4;

/** 軸にそった面 [軸, 位置, 範囲 x 4]。軸は 0 から x, y, z */
type Face = [axis: number, at: number, u0: number, u1: number, v0: number, v1: number];

/** 柵やドアのように、広い面のない形の面。草のように、ななめの面があれば slanted */
const facesOf = (q: ReadonlyArray<number>): { faces: ReadonlyArray<Face>; slanted: boolean } => {
  const faces: Face[] = [];
  let slanted = false;
  for (let i = 0; i < q.length; i += 21) {
    const range = [0, 1, 2].map((k) => {
      const v = [0, 1, 2, 3].map((c) => q[i + 1 + c * 5 + k]!);
      return [Math.min(...v), Math.max(...v)] as const;
    });
    const axis = range.findIndex(([a, b]) => b - a < 0.01);
    if (axis < 0) slanted = true;
    else faces.push([axis, range[axis]![0], ...range[(axis + 1) % 3]!, ...range[(axis + 2) % 3]!]);
  }
  return { faces, slanted };
};

export class Sight {
  readonly #world: World;
  readonly #kind: Uint8Array;
  readonly #wet: Uint8Array;
  readonly #boxes: ReadonlyArray<ReadonlyArray<number> | undefined>;
  readonly #thin: ReadonlyArray<ReturnType<typeof facesOf> | undefined>;
  veil = 0;

  constructor(world: World, { palette }: ReplayData) {
    this.#world = world;
    this.#wet = Uint8Array.from(palette, (p) => (p && !p.e && (p.k === "w" || p.wl) ? 1 : 0));
    this.#boxes = palette.map((p) => (p?.q ? boxOf(p.q) : undefined));
    this.#thin = palette.map((p, i) => (p?.q && !this.#boxes[i] ? facesOf(p.q) : undefined));
    this.#kind = Uint8Array.from(palette, (p, i) => {
      if (!p) return EMPTY;
      if (p.k === "f" || p.k === "l" || (p.k === "w" && p.e)) return OPAQUE;
      if (p.k === "t") return CLEAR;
      return p.k === "w" ? EMPTY : this.#boxes[i] ? BOX : THIN;
    });
  }

  /**
   * 長さ 1 の向き (dx, dy, dz) へ、どこまで見通せるか。max まで何もなければ max。
   * 水面やガラスや草は少しだけさえぎり、重なると見えなくなる。はじめのブロックは調べない。
   * さえぎられた割合は veil に入る
   */
  reach(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number): number {
    const world = this.#world;
    let [bx, by, bz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [sx, sy, sz] = [dx > 0 ? 1 : -1, dy > 0 ? 1 : -1, dz > 0 ? 1 : -1];
    const [ix, iy, iz] = [Math.abs(1 / dx), Math.abs(1 / dy), Math.abs(1 / dz)];
    let tx = dx === 0 ? Infinity : (dx > 0 ? bx + 1 - x : x - bx) * ix;
    let ty = dy === 0 ? Infinity : (dy > 0 ? by + 1 - y : y - by) * iy;
    let tz = dz === 0 ? Infinity : (dz > 0 ? bz + 1 - z : z - bz) * iz;
    let hidden = 0;
    this.veil = 0;
    let wet = this.#wet[world.at(bx, by, bz)]!;
    for (;;) {
      let t: number;
      if (tx <= ty && tx <= tz) [t, tx, bx] = [tx, tx + ix, bx + sx];
      else if (ty <= tz) [t, ty, by] = [ty, ty + iy, by + sy];
      else [t, tz, bz] = [tz, tz + iz, bz + sz];
      if (t >= max) {
        this.veil = hidden;
        return max;
      }
      if (by < 0) return t;
      const v = world.at(bx, by, bz);
      if (this.#wet[v] !== wet) {
        wet = this.#wet[v]!;
        hidden += 0.5;
      }
      const kind = this.#kind[v]!;
      if (kind === OPAQUE) return t;
      if (kind === CLEAR) hidden += 0.3;
      else if (kind === BOX || kind === THIN) {
        const hit = this.#hit(v, [x - bx, y - by, z - bz], [dx, dy, dz], t, Math.min(tx, ty, tz));
        if (hit !== undefined) return Math.min(max, hit);
        if (this.#thin[v]?.slanted) hidden += 0.35;
      }
      if (hidden >= 1) return t;
    }
  }
  /** from から to までのあいだに、ブロックの中の形に当たるところ。o はブロックの角から見た始点 */
  #hit(v: number, o: ReadonlyArray<number>, d: ReadonlyArray<number>, from: number, to: number): number | undefined {
    const box = this.#boxes[v];
    if (box) {
      for (let k = 0; k < 3; k++) {
        const [p, q] = [(box[k]! - o[k]!) / d[k]!, (box[k + 3]! - o[k]!) / d[k]!];
        from = Math.max(from, Math.min(p, q));
        to = Math.min(to, Math.max(p, q));
      }
      return from < to ? from : undefined;
    }
    let nearest: number | undefined;
    for (const [axis, at, u0, u1, v0, v1] of this.#thin[v]!.faces) {
      const s = (at - o[axis]!) / d[axis]!;
      if (!(s > 0) || s >= (nearest ?? Infinity)) continue;
      const [m, n] = [(axis + 1) % 3, (axis + 2) % 3];
      const [p, q] = [o[m]! + d[m]! * s, o[n]! + d[n]! * s];
      if (p >= u0 && p <= u1 && q >= v0 && q <= v1) nearest = s;
    }
    return nearest;
  }

  /** 2 点のあいだが、どれだけはっきり見通せるか (0 から 1) */
  between(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
    const d = Math.hypot(bx - ax, by - ay, bz - az);
    if (d < 0.01) return 1;
    return this.reach(ax, ay, az, (bx - ax) / d, (by - ay) / d, (bz - az) / d, d) >= d ? 1 - this.veil : 0;
  }
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    return this.between(ax, ay, az, bx, by, bz) > 0;
  }

  /** カメラを置けるだけの、すき間があるか */
  roomy(x: number, y: number, z: number, margin = 0.35): boolean {
    const world = this.#world;
    if (x < 1 || y < 1 || z < 1 || x > world.NX - 1 || z > world.NZ - 1) return false;
    const blocked = (X: number, Y: number, Z: number) => {
      const kind = this.#kind[world.at(Math.floor(X), Math.floor(Y), Math.floor(Z))]!;
      return kind === OPAQUE || kind === CLEAR || kind === THIN || (kind === BOX && world.isSolid(X, Y, Z));
    };
    return !blocked(x, y, z) && ![margin, -margin].some((m) => blocked(x + m, y, z) || blocked(x, y + m, z) || blocked(x, y, z + m));
  }
}
