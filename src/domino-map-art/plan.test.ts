import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { placedBlocks, topView } from "./blocks.ts";
import { autoMask, CELL_KINDS, type CellKind, hasPowder, kindsOf, MASK_COLORS, maskOf, paintRgba, readMask } from "./cells.ts";
import { AREA, COLORS, type Picture, resize, SIZE, toPicture } from "./color.ts";
import { fallTimes } from "./fall.ts";
import { makePlan, type Plan, PlanError, type PlanOptions, random, TRIGGER_HEIGHT } from "./plan.ts";

/** サンプルの PNG (8 ビットの RGB) を、RGBA にする */
const readRgba = (name: string, size = SIZE): Uint8Array => {
  const png = fs.readFileSync(`public/apps/domino-map-art/${name}.png`);
  const data: Buffer[] = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") data.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  assert.deepEqual([...png.subarray(16, 29)], [0, 0, 0, size, 0, 0, 0, size, 8, 2, 0, 0, 0]);
  const raw = inflateSync(Buffer.concat(data));
  const rgb = new Uint8Array(size * size * 3);
  for (let i = 0; i < rgb.length; i++) {
    const [x, z] = [i % (size * 3), Math.floor(i / (size * 3))];
    const left = x >= 3 ? rgb[i - 3]! : 0;
    const up = z > 0 ? rgb[i - size * 3]! : 0;
    const corner = x >= 3 && z > 0 ? rgb[i - size * 3 - 3]! : 0;
    const guess = left + up - corner;
    const [a, b, c] = [left, up, corner].map((v) => Math.abs(guess - v)) as [number, number, number];
    const paeth = a <= b && a <= c ? left : b <= c ? up : corner;
    rgb[i] = raw[z * (size * 3 + 1) + 1 + x]! + [0, left, up, (left + up) >> 1, paeth][raw[z * (size * 3 + 1)]!]!;
  }
  return Uint8Array.from({ length: size * size * 4 }, (_, i) => (i % 4 === 3 ? 255 : rgb[Math.floor(i / 4) * 3 + (i % 4)]!));
};
const before = toPicture(readRgba("sample-2024"), false);
const after = toPicture(readRgba("sample-2025"), false);
const mask = readMask(readRgba("sample-mask"));
const autoKinds = (a: Picture, b: Picture, light: boolean) => kindsOf(autoMask(a, b, light), a, b);

const ROOM = 319 - 63;
const options = { before, after, kinds: kindsOf(mask, before, after), room: ROOM, shape: "tall", fewer: false, seed: 1 } satisfies PlanOptions;

const DELTA: Readonly<Record<string, readonly [number, number]>> = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

/**
 * ブロックを置いた世界で、壊すブロックを壊したあとを、ゲームの決まりだけで最後まで進める。
 * 積み方の計算は使わないので、計算がまちがっていれば、ここで絵が合わなくなる
 */
const simulate = (plan: Plan) => {
  const { size } = plan;
  const world = new Map<string, string>();
  const facing = new Map<string, string>();
  for (const { x, y, z, block } of placedBlocks(plan)) {
    const at = key(x, y, z);
    assert.ok(!world.has(at), `${at} に 2 つのブロックがあります`);
    world.set(at, block.id);
    if (block.properties?.["facing"]) facing.set(at, block.properties["facing"]);
  }
  const isFull = (id: string | undefined) => id !== undefined && !/torch|carpet/.test(id);
  /** そのブロックが、いまの場所にとどまれるか */
  const stays = (x: number, y: number, z: number): boolean => {
    const id = world.get(key(x, y, z))!;
    if (id === "wall_torch") {
      const [dx, dz] = DELTA[facing.get(key(x, y, z))!]!;
      return isFull(world.get(key(x - dx, y, z - dz)));
    }
    if (/carpet$|concrete_powder$/.test(id)) return world.has(key(x, y - 1, z));
    return true;
  };
  for (const at of world.keys()) {
    const [x, y, z] = at.split(",").map(Number) as [number, number, number];
    assert.ok(stays(x, y, z), `${at} の ${world.get(at)} は、置いたときに支えがありません`);
  }
  const seen = (): string[] => {
    const tops = new Map<number, [number, string]>();
    for (const [at, id] of world) {
      const [x, y, z] = at.split(",").map(Number) as [number, number, number];
      if (y < 0 || id === "stone") continue;
      if (y > (tops.get(z * size + x)?.[0] ?? -1)) tops.set(z * size + x, [y, id]);
    }
    return Array.from({ length: size * size }, (_, i) => tops.get(i)?.[1].replace(/_(wool|carpet|concrete_powder|stained_glass)$/, "") ?? "");
  };
  const first = seen();
  const trigger = key(plan.trigger % size, TRIGGER_HEIGHT, Math.floor(plan.trigger / size));
  assert.equal(world.get(trigger), "stone");
  world.delete(trigger);
  const queue: [number, number, number][] = [trigger.split(",").map(Number) as [number, number, number]];
  for (const [x, y, z] of queue) {
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const [X, Y, Z] = [x + dx, y + dy, z + dz];
      const at = key(X, Y, Z);
      const id = world.get(at);
      if (id === undefined || stays(X, Y, Z)) continue;
      world.delete(at);
      queue.push([X, Y, Z]);
      if (!id.endsWith("concrete_powder")) continue;
      let floor = Y - 1;
      while (!world.has(key(X, floor, Z))) floor--;
      assert.ok(isFull(world.get(key(X, floor, Z))), `${at} のコンクリートパウダーが、${world.get(key(X, floor, Z))} の上に落ちて壊れます`);
      world.set(key(X, floor + 1, Z), id);
    }
  }
  return { first, last: seen(), world };
};

const names = (picture: Picture) => Array.from(picture, (color) => COLORS[color]!.id);

const check = (plan: Plan, room = ROOM) => {
  const { first, last, world } = simulate(plan);
  assert.deepEqual(first, names(topView(plan).picture), "落ちる前の、上から見た絵");
  assert.deepEqual(last, names(plan.after), "落ちたあとの、上から見た絵");
  for (const at of world.keys()) assert.ok(Number(at.split(",")[1]) <= 0, `${at} に ${world.get(at)} が残っています`);
  assert.ok(plan.top <= room, `高さ ${plan.top} が ${room} を超えています`);
};

test("2024→2025 のサンプルで、マスクのとおりに積み、落ちる前と後の絵が合う", () => {
  const plan = makePlan(options);
  check(plan);
  assert.deepEqual(maskOf(plan.kinds), mask, "手で描いたマスクは、変えずに使える");
  assert.deepEqual(topView(plan).picture, before);
  assert.ok(plan.top > 200, `高くのばしたのに ${plan.top} 段しかありません`);
});

test("7×7 の小さいサンプルも、マスクのとおりに積み、落ちる前と後の絵が合う", () => {
  const [small, snake] = [toPicture(readRgba("sample-24", 7), false), toPicture(readRgba("sample-snake", 7), false)];
  const smallMask = readMask(readRgba("sample-24-mask", 7));
  for (const shape of ["tall", "low"] as const) {
    for (let seed = 1; seed <= 20; seed++) {
      const plan = makePlan({ ...options, before: small, after: snake, kinds: kindsOf(smallMask, small, snake), shape, seed });
      assert.equal(plan.size, 7);
      check(plan);
      assert.deepEqual(maskOf(plan.kinds), smallMask);
      assert.deepEqual(topView(plan).picture, small);
    }
  }
});

test("絵の大きさを変えても、色の並びは同じ", () => {
  const small = Uint8Array.from({ length: 49 }, (_, i) => i % 16);
  const large = resize(small, SIZE);
  assert.equal(large.length, AREA);
  assert.deepEqual(resize(large, 7), small);
  assert.equal(large[0], small[0]);
  assert.equal(large.at(-1), small.at(-1));
});

test("マスクを自動で決めても、落ちる前と後の絵が合う", () => {
  for (const shape of ["tall", "low"] as const) {
    for (const fewer of [false, true]) {
      const plan = makePlan({ ...options, kinds: autoKinds(before, after, true), shape, fewer });
      check(plan);
      assert.deepEqual(topView(plan).picture, before);
    }
  }
});

test("先に床へ置くと、落ちるブロックが減る", () => {
  const powders = (fewer: boolean) => makePlan({ ...options, kinds: autoKinds(before, after, false), fewer }).kinds.filter(hasPowder).length;
  assert.ok(powders(true) < powders(false) * 0.8);
});

/** 色の違うところが、いろいろな形をした絵 */
const shapes: Readonly<Record<string, (x: number, z: number) => boolean>> = {
  全部: () => true,
  "1 マス": (x, z) => x === 70 && z === 3,
  四隅: (x, z) => (x === 0 || x === SIZE - 1) && (z === 0 || z === SIZE - 1),
  市松: (x, z) => (x + z) % 2 === 0,
  とびとび: (x, z) => x % 9 === 4 && z % 9 === 4,
  明かりのところだけ: (x, z) => x % 8 === 4 && z % 8 === 4,
  // 端から端まで 4000 マスほど歩くので、近道を足さないと高さが足りない
  つづら折り: (x, z) => x % 4 === 0 || z === (x % 8 < 4 ? 0 : SIZE - 1),
};
for (const [name, differs] of Object.entries(shapes)) {
  test(`違うところが「${name}」の絵`, () => {
    const a = new Uint8Array(AREA).fill(3);
    const b = a.map((color, i) => (differs(i % SIZE, Math.floor(i / SIZE)) ? 5 : color));
    for (const shape of ["tall", "low"] as const) {
      const plan = makePlan({ ...options, before: a, after: b, kinds: autoKinds(a, b, true), shape });
      check(plan);
      assert.deepEqual(topView(plan).picture, a);
    }
  });
}

test("どんなマスクでも、足りないところを補って積める", () => {
  const rng = random(7);
  const noise = (values: readonly CellKind[]) => Array.from({ length: AREA }, () => values[Math.floor(rng() * values.length)]!);
  for (const kinds of [noise(CELL_KINDS), noise(["dualFallen", "dualLight"]), noise(["singleLight", "dualLight", "singleFallen"])]) check(makePlan({ ...options, kinds }));
});

test("低い空では、低く積む", () => {
  const kinds = autoKinds(before, after, true);
  check(makePlan({ ...options, kinds, room: 150 }), 150);
  assert.throws(() => makePlan({ ...options, kinds, room: 20 }), (error) => error instanceof PlanError && error.reason === "room");
});

test("同じ絵からは作れない", () => {
  assert.throws(() => makePlan({ ...options, before, after: before, kinds: autoKinds(before, before, true) }), (error) => error instanceof PlanError && error.reason === "same");
});

test("同じ seed なら同じ積み方、違えば違う積み方", () => {
  assert.deepEqual(makePlan(options), makePlan(options));
  assert.notDeepEqual(makePlan(options).heights, makePlan({ ...options, seed: 2 }).heights);
});

test("支えているマスが落ちてから、上が落ちる", () => {
  const plan = makePlan(options);
  const { torch, powder, end } = fallTimes(plan);
  assert.equal(torch[plan.start], 0);
  for (let i = 0; i < AREA; i++) if (hasPowder(plan.kinds[i]!)) assert.equal(powder[i], (plan.heights[i]! - TRIGGER_HEIGHT) * 2);
  assert.ok(end > Math.max(...powder));
});

test("マスクの画像は、保存して読み込むと元に戻る", () => {
  const kinds = kindsOf(mask, before, after);
  assert.deepEqual(readMask(paintRgba(kinds.length, (i) => MASK_COLORS[kinds[i]!])), mask);
});
