// コンクリートパウダーと松明の積み方を決める。
//
// コンクリートパウダーは、下が松明なら落ちない。その松明は、隣のマスのコンクリートパウダーの横に付ける。
// 隣が落ちると松明が外れて、上のコンクリートパウダーも落ちる。これを 1 マスから枝分かれさせて、1 段ずつ高くしていく
import { type Picture, sideOf } from "./color.ts";
import { type CellKind, hasCarpet, hasPowder, isLight } from "./cells.ts";

export const DIRECTIONS = ["north", "south", "west", "east"] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** 高くのばすか、低くおさえるか */
export type Shape = "tall" | "low";

export interface PlanOptions {
  readonly before: Picture;
  readonly after: Picture;
  readonly kinds: ReadonlyArray<CellKind>;
  /** 床の絵の段から数えて、ブロックを置ける段の数 */
  readonly room: number;
  readonly shape: Shape;
  /** 枝の先のマスは、2 枚目の色を先に床へ置いて、落とすコンクリートパウダーを減らす */
  readonly fewer: boolean;
  readonly seed: number;
}

export interface Plan {
  /** 1 辺のマスの数 */
  readonly size: number;
  readonly before: Picture;
  readonly after: Picture;
  readonly kinds: ReadonlyArray<CellKind>;
  /**
   * 松明の上のブロック (コンクリートパウダーか、それが無いマスではカーペット) の、床の絵の段からの高さ。
   * 空中に何も無いマスは 0
   */
  readonly heights: Uint16Array;
  /** 松明を付けるマスの向き。DIRECTIONS の番号で、空中に何も無いマスは -1 */
  readonly supports: Int8Array;
  /** はじめに落ちるマス */
  readonly start: number;
  /** 壊すと始まるブロックを置くマス。高さは TRIGGER_HEIGHT */
  readonly trigger: number;
  /** いちばん高いブロックの、床の絵の段からの高さ */
  readonly top: number;
}

/** 壊すと始まるブロックの高さ。ここに松明を付け、その上がはじめのコンクリートパウダー */
export const TRIGGER_HEIGHT = 1;
const START_HEIGHT = TRIGGER_HEIGHT + 1;

/** 積み方を決められなかった理由 */
export class PlanError extends Error {
  readonly reason: "same" | "room";
  constructor(reason: "same" | "room") {
    super(reason === "same" ? "2 枚の絵に違うところがありません" : "高さが足りません");
    this.reason = reason;
  }
}

/** 決まった順に数を出す乱数 (mulberry32)。同じ seed なら同じ積み方になる */
export const random = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let v = Math.imul(a ^ (a >>> 15), a | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
};

/** 1 辺が size マスの絵の、四方のマスの番号 (外は -1)。direction は DIRECTIONS の番号 */
export const neighbor = (size: number, i: number, direction: number): number => {
  switch (direction) {
    case 0:
      return i >= size ? i - size : -1;
    case 1:
      return i < size * (size - 1) ? i + size : -1;
    case 2:
      return i % size > 0 ? i - 1 : -1;
    default:
      return i % size < size - 1 ? i + 1 : -1;
  }
};

/** 小さい順に取り出せる入れ物 */
class Heap {
  readonly #items: [cost: number, cell: number][] = [];
  get size(): number {
    return this.#items.length;
  }
  push(cost: number, cell: number): void {
    const items = this.#items;
    let i = items.length;
    items.push([cost, cell]);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (items[up]![0] <= cost) break;
      items[i] = items[up]!;
      i = up;
    }
    items[i] = [cost, cell];
  }
  pop(): [cost: number, cell: number] {
    const items = this.#items;
    const first = items[0]!;
    const last = items.pop()!;
    const n = items.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let down = i * 2 + 1;
        if (down >= n) break;
        if (down + 1 < n && items[down + 1]![0] < items[down]![0]) down++;
        if (items[down]![0] >= last[0]) break;
        items[i] = items[down]!;
        i = down;
      }
      items[i] = last;
    }
    return first;
  }
}

/** そのマスにコンクリートパウダーを置くことにする。明かりは無くなる */
const upgrade = (kinds: CellKind[], i: number): void => {
  kinds[i] = hasCarpet(kinds[i]!) ? "dualNormal" : "singleNormal";
};

/** 道にするマスを増やす手間。明かりのマスは、なるべく避ける */
const upgradeCost = (kind: CellKind): number => (hasPowder(kind) ? 0 : isLight(kind) ? 8 : 1);

/** 近い順に広げて、マスごとの手間と、どこから来たかを求める */
const spread = (size: number, sources: Iterable<number>, cost: (cell: number) => number): { distance: Float64Array; from: Int16Array; label: Int16Array } => {
  const area = size * size;
  const distance = new Float64Array(area).fill(Infinity);
  const from = new Int16Array(area).fill(-1);
  const label = new Int16Array(area).fill(-1);
  const heap = new Heap();
  for (const s of sources) {
    distance[s] = 0;
    label[s] = s;
    heap.push(0, s);
  }
  while (heap.size > 0) {
    const [d, i] = heap.pop();
    if (d > distance[i]!) continue;
    for (let k = 0; k < 4; k++) {
      const to = neighbor(size, i, k);
      if (to < 0) continue;
      const next = d + cost(to);
      if (next >= distance[to]!) continue;
      distance[to] = next;
      from[to] = i;
      label[to] = label[i]!;
      heap.push(next, to);
    }
  }
  return { distance, from, label };
};

/** 松明を付けられる隣が無いカーペットのマスに、隣を作る */
const supportCarpets = (kinds: CellKind[]): void => {
  const size = sideOf(kinds);
  for (let i = 0; i < kinds.length; i++) {
    if (!hasCarpet(kinds[i]!) || hasPowder(kinds[i]!)) continue;
    const around = DIRECTIONS.map((_, k) => neighbor(size, i, k)).filter((to) => to >= 0);
    if (around.some((to) => hasPowder(kinds[to]!))) continue;
    if (!isLight(kinds[i]!)) {
      upgrade(kinds, i);
      continue;
    }
    const to = around.sort((a, b) => upgradeCost(kinds[a]!) - upgradeCost(kinds[b]!) || Number(hasCarpet(kinds[b]!)) - Number(hasCarpet(kinds[a]!)))[0]!;
    upgrade(kinds, to);
  }
};

/** はなれているコンクリートパウダーのかたまりを、いちばん少ないマスでつなぐ (Kruskal 法) */
const connect = (kinds: CellKind[]): void => {
  const size = sideOf(kinds);
  const { distance, from, label } = spread(
    size,
    kinds.flatMap((kind, i) => (hasPowder(kind) ? [i] : [])),
    (to) => upgradeCost(kinds[to]!),
  );
  const parent = Int16Array.from(kinds, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const edges: [cost: number, a: number, b: number][] = [];
  for (let i = 0; i < kinds.length; i++) {
    for (const k of [1, 3]) {
      const to = neighbor(size, i, k);
      if (to >= 0 && label[i] !== label[to]) edges.push([distance[i]! + distance[to]!, i, to]);
    }
  }
  for (const [, a, b] of edges.sort((p, q) => p[0] - q[0])) {
    const [ra, rb] = [root(label[a]!), root(label[b]!)];
    if (ra === rb) continue;
    parent[ra] = rb;
    for (const end of [a, b]) {
      for (let i = end; i >= 0; i = from[i]!) if (!hasPowder(kinds[i]!)) upgrade(kinds, i);
    }
  }
};

/** コンクリートパウダーのマスだけを通って start から広げたときの、段の数とその最大。届かないマスは -1 */
const depthsFrom = (kinds: ReadonlyArray<CellKind>, start: number): { depths: Int16Array; farthest: number; max: number } => {
  const size = sideOf(kinds);
  const depths = new Int16Array(kinds.length).fill(-1);
  depths[start] = 0;
  const queue = [start];
  for (const i of queue) {
    for (let k = 0; k < 4; k++) {
      const to = neighbor(size, i, k);
      if (to < 0 || depths[to] !== -1 || !hasPowder(kinds[to]!)) continue;
      depths[to] = depths[i]! + 1;
      queue.push(to);
    }
  }
  const farthest = queue.at(-1)!;
  return { depths, farthest, max: depths[farthest]! };
};

/** 道のりで測った、だいたいまんなかのマスと、そこからいちばん遠いマスまでの段の数 */
const middle = (kinds: ReadonlyArray<CellKind>): { center: number; max: number } => {
  let center = kinds.findIndex(hasPowder);
  let { farthest, max } = depthsFrom(kinds, center);
  /** はしのマスのうち、いちばん遠いものまでの段の数 */
  const worst = new Int16Array(kinds.length);
  // はしのマスを 1 つずつ見つけて、見つけたはし全部から遠くないマスを選び直す
  for (let n = 0; n < 12; n++) {
    const { depths } = depthsFrom(kinds, farthest);
    let next = center;
    for (let i = 0; i < kinds.length; i++) {
      if (depths[i] === -1) continue;
      worst[i] = Math.max(worst[i]!, depths[i]!);
    }
    for (let i = 0; i < kinds.length; i++) if (depths[i] !== -1 && worst[i]! < worst[next]!) next = i;
    const found = depthsFrom(kinds, next);
    farthest = found.farthest;
    if (found.max < max) [center, max] = [next, found.max];
    // いちばん遠いマスが、もう見つけたはしなら、これより良くはならない
    if (found.max <= worst[next]!) break;
  }
  return { center, max };
};

/** 高さの上限を超える長い道があれば、近道を足す */
const shorten = (kinds: CellKind[], limit: number): CellKind[] => {
  if (middle(kinds).max <= limit) return kinds;
  const size = sideOf(kinds);
  let center = -1;
  let best = Infinity;
  for (let i = 0; i < kinds.length; i++) {
    if (!hasPowder(kinds[i]!)) continue;
    const d = Math.abs((i % size) - size / 2) + Math.abs(Math.floor(i / size) - size / 2);
    if (d < best) [best, center] = [d, i];
  }
  // 近道のマスを増やす手間を、少しずつ小さくしていく
  for (const penalty of [32, 16, 8, 4, 2, 1, 0]) {
    const { from } = spread(size, [center], (to) => 1 + penalty * upgradeCost(kinds[to]!));
    const shorter = [...kinds];
    const done = new Uint8Array(kinds.length);
    for (let cell = 0; cell < kinds.length; cell++) {
      if (!hasPowder(kinds[cell]!)) continue;
      for (let i = cell; i >= 0 && !done[i]; i = from[i]!) {
        done[i] = 1;
        if (!hasPowder(shorter[i]!)) upgrade(shorter, i);
      }
    }
    if (middle(shorter).max <= limit) return shorter;
  }
  throw new PlanError("room");
};

interface Tree {
  readonly start: number;
  /** はじめのマスから数えた段。コンクリートパウダーが無いマスは -1 */
  readonly depths: Int16Array;
  readonly supports: Int8Array;
  readonly max: number;
}

/** 決まったところの隣を、でたらめな順に 1 マスずつ決めていく。limit を超えたら undefined */
const growRandomly = (kinds: ReadonlyArray<CellKind>, start: number, limit: number, rng: () => number): Tree | undefined => {
  const size = sideOf(kinds);
  const depths = new Int16Array(kinds.length).fill(-1);
  const supports = new Int8Array(kinds.length).fill(-1);
  /** まだ決まっていないマスと、松明を付ける向き (マス * 4 + 向き) */
  const edges: number[] = [];
  let max = 0;
  const add = (i: number, depth: number) => {
    depths[i] = depth;
    max = Math.max(max, depth);
    for (let k = 0; k < 4; k++) {
      const to = neighbor(size, i, k);
      // 向きの番号は、2 つずつ反対の向きになっている
      if (to >= 0 && depths[to] === -1 && hasPowder(kinds[to]!)) edges.push(to * 4 + (k ^ 1));
    }
  };
  add(start, 0);
  while (edges.length > 0) {
    const pick = Math.floor(rng() * edges.length);
    const edge = edges[pick]!;
    edges[pick] = edges.at(-1)!;
    edges.pop();
    const [i, k] = [edge >> 2, edge & 3];
    if (depths[i] !== -1) continue;
    supports[i] = k;
    add(i, depths[neighbor(size, i, k)]! + 1);
    if (max > limit) return undefined;
  }
  return { start, depths, supports, max };
};

/** マスごとにでたらめな手間を付けて、近い順に決めていく。wobble が 0 なら、段の数がいちばん少なくなる */
const growNearest = (kinds: ReadonlyArray<CellKind>, start: number, wobble: number, rng: () => number): Tree => {
  const size = sideOf(kinds);
  const costs = Float64Array.from(kinds, (kind) => (hasPowder(kind) ? 1 + wobble * rng() : Infinity));
  const { from } = spread(size, [start], (to) => costs[to]!);
  const depths = new Int16Array(kinds.length).fill(-1);
  const supports = new Int8Array(kinds.length).fill(-1);
  depths[start] = 0;
  let max = 0;
  for (let cell = 0; cell < kinds.length; cell++) {
    if (!hasPowder(kinds[cell]!)) continue;
    const way: number[] = [];
    for (let i = cell; depths[i] === -1; i = from[i]!) way.push(i);
    for (const i of way.reverse()) {
      depths[i] = depths[from[i]!]! + 1;
      supports[i] = DIRECTIONS.findIndex((_, k) => neighbor(size, i, k) === from[i]);
      max = Math.max(max, depths[i]!);
    }
  }
  return { start, depths, supports, max };
};

/** 高い積み方を探す回数 */
const ATTEMPTS = 24;

const grow = (kinds: ReadonlyArray<CellKind>, shape: Shape, limit: number, rng: () => number): Tree => {
  const powders = kinds.flatMap((kind, i) => (hasPowder(kind) ? [i] : []));
  if (shape === "tall") {
    let best: Tree | undefined;
    for (let n = 0; n < ATTEMPTS && (best?.max ?? 0) < limit - 2; n++) {
      const tree = growRandomly(kinds, powders[Math.floor(rng() * powders.length)]!, limit, rng);
      if (tree && tree.max > (best?.max ?? -1)) best = tree;
    }
    if (best) return best;
  }
  const { center } = middle(kinds);
  for (const wobble of shape === "tall" ? [4, 2, 1, 0.5, 0.25] : []) {
    const tree = growNearest(kinds, center, wobble, rng);
    if (tree.max <= limit) return tree;
  }
  // どの道も同じ手間だと、同じ向きの枝ばかりになるので、段の数が変わらないくらいに少しだけ変える
  const tree = growNearest(kinds, center, 1 / kinds.length, rng);
  if (tree.max > limit) throw new PlanError("room");
  return tree;
};

export const makePlan = ({ before, after, kinds: wanted, room, shape, fewer, seed }: PlanOptions): Plan => {
  const size = sideOf(wanted);
  const area = wanted.length;
  const rng = random(seed);
  let kinds = [...wanted];
  if (!kinds.some((kind) => hasPowder(kind) || hasCarpet(kind))) throw new PlanError("same");
  supportCarpets(kinds);
  connect(kinds);
  // いちばん高いマスでも、コンクリートパウダーの上にカーペットが載る
  const limit = room - 1 - START_HEIGHT;
  if (limit < 0) throw new PlanError("room");
  kinds = shorten(kinds, limit);

  const { start, depths, supports } = grow(kinds, shape, limit, rng);
  const heights = new Uint16Array(area);
  /** 松明が付いている数 */
  const load = new Uint8Array(area);
  for (let i = 0; i < area; i++) {
    if (hasPowder(kinds[i]!)) heights[i] = START_HEIGHT + depths[i]!;
  }
  for (let i = 0; i < area; i++) {
    if (!hasCarpet(kinds[i]!) || hasPowder(kinds[i]!)) continue;
    const choices = [0, 1, 2, 3].filter((k) => neighbor(size, i, k) >= 0 && hasPowder(kinds[neighbor(size, i, k)]!));
    const low = Math.min(...choices.map((k) => heights[neighbor(size, i, k)]!));
    const k = shape === "low" ? choices.find((c) => heights[neighbor(size, i, c)] === low)! : choices[Math.floor(rng() * choices.length)]!;
    supports[i] = k;
    heights[i] = heights[neighbor(size, i, k)]! + 1;
  }
  for (let i = 0; i < area; i++) if (supports[i]! >= 0) load[neighbor(size, i, supports[i]!)]!++;

  // つなぐために変えたが、だれも支えていないマスは、もとに戻す。戻すと、支えていた隣も要らなくなることがある
  for (let cell = 0; cell < area; cell++) {
    for (let i = cell; i !== start && load[i] === 0 && kinds[i] !== wanted[i];) {
      const to = neighbor(size, i, supports[i]!);
      kinds[i] = wanted[i]!;
      if (hasCarpet(kinds[i]!)) break;
      heights[i] = 0;
      supports[i] = -1;
      load[to]!--;
      i = to;
    }
  }
  if (fewer) {
    for (let i = 0; i < area; i++) if (i !== start && load[i] === 0 && kinds[i] === "dualNormal") kinds[i] = "dualFallen";
  }

  // 壊すブロックは、床にもう 2 枚目の色があるマスの上がよい (足場になる)
  const sides = [1, 0, 3, 2].filter((k) => neighbor(size, start, k) >= 0);
  const side = sides.find((k) => !hasPowder(kinds[neighbor(size, start, k)]!)) ?? sides[0]!;
  supports[start] = side;

  let top = 0;
  for (let i = 0; i < area; i++) if (heights[i]! > 0) top = Math.max(top, heights[i]! + (kinds[i] === "dualNormal" ? 1 : 0));
  return { size, before, after, kinds, heights, supports, start, trigger: neighbor(size, start, side), top };
};
