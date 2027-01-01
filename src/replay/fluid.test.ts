import assert from "node:assert/strict";
import { test } from "node:test";
import { cornerHeights, flowOf, flowUV, SOURCE, stopsFluid } from "./fluid.ts";

/** 3 x 3 の高さ。行が z (北から)、列が x (西から) */
const around = (rows: ReadonlyArray<ReadonlyArray<number>>) => (dx: number, dz: number) => rows[dz + 1]![dx + 1]!;
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} は ${expected} のはず`);
const [S, A, B] = [SOURCE, 7 / 9, 6 / 9];

test("広い水面は平ら", () => {
  for (const h of cornerHeights(around([[S, S, S], [S, S, S], [S, S, S]]))) near(h, S);
});

test("上も水なら、いちばん上まである", () => {
  assert.deepEqual(cornerHeights(around([[0, 0, 0], [0, 1, 0], [0, 0, 0]])), [1, 1, 1, 1]);
});

test("壁にはさまれて東へ流れる水は、東へ下がる", () => {
  const [nw, sw, ne, se] = cornerHeights(around([[-1, -1, -1], [S, A, B], [-1, -1, -1]]));
  near(nw, (S * 10 + A) / 11);
  near(ne, (A + B) / 2);
  near(sw, nw);
  near(se, ne);
  assert.ok(nw > ne);
});

test("滝に触れる角は、滝の高さまで上がる", () => {
  const [nw, sw, ne, se] = cornerHeights(around([[-1, -1, -1], [1, A, B], [-1, -1, -1]]));
  assert.deepEqual([nw, sw], [1, 1]);
  assert.ok(ne < 1 && se < 1);
});

test("隣り合う水は、くっつく角の高さが同じ", () => {
  // 西から S, A, B と下がる 3 列。まんなかの東の角と、その東隣の西の角
  const row = [S, A, B, 5 / 9];
  const at = (x: number) => cornerHeights((dx) => row[x + dx] ?? 0);
  near(at(1)[2], at(2)[0]);
  near(at(1)[3], at(2)[1]);
});

test("流れる向きは、低いほうへ向く", () => {
  const drops = (rows: ReadonlyArray<ReadonlyArray<number>>) => flowOf((dx, dz) => (around(rows)(dx, dz) < 0 ? 0 : A - around(rows)(dx, dz)));
  const east = drops([[-1, -1, -1], [S, A, B], [-1, -1, -1]])!;
  assert.ok(east[0] > 0);
  near(east[1], 0);
  assert.equal(drops([[A, A, A], [A, A, A], [A, A, A]]), undefined);
  // 南東へ斜めに流れる
  const diagonal = drops([[S, S, A], [S, A, B], [A, B, B]])!;
  near(diagonal[0], diagonal[1]);
  assert.ok(diagonal[0] > 0);
});

test("模様の下が、流れる先を向く", () => {
  const south = flowUV([0, 1]);
  // 北西, 南西, 北東, 南東
  for (const [i, [u, v]] of [[0.25, 0.25], [0.25, 0.75], [0.75, 0.25], [0.75, 0.75]].entries()) {
    near(south[i]![0], u!);
    near(south[i]![1], v!);
  }
  const east = flowUV([1, 0]);
  assert.ok(east[2]![1] > east[0]![1] && east[3]![1] > east[1]![1]);
});

test("水を止めるブロックと、流れこめるブロック", () => {
  /** x, y, z の大きさの箱の、対角の 2 面 */
  const box = (x: number, y: number, z: number) => [
    0, ...[[0, 0, 0], [x, 0, 0], [x, 0, z], [0, 0, z]].flatMap((p) => [...p, 0, 0]),
    0, ...[[0, y, 0], [x, y, 0], [x, y, z], [0, y, z]].flatMap((p) => [...p, 0, 0]),
  ];
  const shape = (n: string, q: ReadonlyArray<number>) => stopsFluid({ k: "b", n, c: [], q });
  assert.ok(stopsFluid({ k: "f", n: "stone", c: [] }));
  assert.ok(stopsFluid({ k: "t", n: "glass", c: [] }));
  assert.ok(!stopsFluid(null));
  assert.ok(!stopsFluid({ k: "w", n: "lava", c: [] }));
  assert.ok(shape("stone_slab", box(1, 0.5, 1)));
  assert.ok(shape("oak_fence", box(0.25, 1, 0.25)));
  assert.ok(shape("campfire", box(1, 0.45, 1)));
  assert.ok(shape("oak_wall_sign", box(1, 0.5, 0.1)));
  assert.ok(!shape("white_carpet", box(1, 1 / 16, 1)));
  assert.ok(!shape("short_grass", box(1, 1, 1)));
  assert.ok(!shape("wall_torch", box(0.2, 1, 0.2)));
});
