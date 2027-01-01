import assert from "node:assert/strict";
import { test } from "node:test";
import { labyrinth } from "../lib/labyrinth-blocks.ts";
import { World } from "../replay/world.ts";
import { Body } from "./body.ts";

const { data } = labyrinth;
const world = new World(labyrinth);
const body = new Body(world, data);
const [OX, OY, OZ] = data.origin;
/** ゲームの中の座標に立つ */
const stand = (x: number, y: number, z: number) => body.put(x - OX, y - OY, z - OZ);

test("どの看板にもぶつからない", () => {
  let signs = 0;
  const hits: string[] = [];
  for (const [i, v] of labyrinth.world.entries()) {
    if (!data.palette[v]?.n.endsWith("_sign")) continue;
    signs++;
    const [x, y, z] = [i % world.NX, Math.floor(i / world.NX / world.NZ), Math.floor(i / world.NX) % world.NZ];
    if ([0.1, 0.5, 0.9].some((h) => body.solid(x + 0.5, y + h, z + 0.5))) hits.push([x + OX, y + OY, z + OZ].join());
  }
  assert.ok(signs > 100);
  assert.deepEqual(hits, []);
});

test("斜めに立っている看板を通り抜けて歩ける", () => {
  for (const [x, y, z] of [[15, 63, 45], [10, 63, 54], [29, 76, 39], [29, 76, 48]] as const) {
    assert.match(data.palette[world.at(x - OX, y - OY, z - OZ)]?.n ?? "", /_sign$/);
    const ways = [[1, 0], [0, 1]].map(([dx, dz]) => {
      stand(x + 0.5 - dx!, y, z + 0.5 - dz!);
      body.walk(dx! * 2, dz! * 2);
      return Math.hypot(body.x + OX - (x + 0.5 + dx!), body.y + OY - y, body.z + OZ - (z + 0.5 + dz!)) < 0.01;
    });
    assert.ok(ways.includes(true), `${x},${y},${z} の看板で止まる`);
  }
});

test("壁では止まる", () => {
  // 0F の看板のそばから、東の壁 (x = 12) へ
  stand(10.5, 63, 52.5);
  body.walk(5, 0);
  assert.ok(body.x + OX > 11.5 && body.x + OX < 12);
});

test("階段を、目の高さが跳ばずに上り下りできる", () => {
  const speed = 4.6 / 60;
  // 4F から 5F へ上る、9 段の階段
  stand(32.5, 112, 39.5);
  for (const way of [1, -1]) {
    const start = body.y;
    for (let i = 0; i < 11 / speed; i++) {
      const before = body.eye;
      body.walk(0, speed * way);
      body.sink(1 / 60);
      body.settle(1 / 60);
      assert.ok(Math.abs(body.eye - before) < speed * 1.3, `${i} コマめに ${body.eye - before} 動く`);
    }
    assert.ok(Math.abs(body.y - start - 9 * way) < 0.1);
  }
});

test("階段は、半ブロックずつの 2 段", () => {
  // 南 (z が大きい方) へ上る階段
  const [x, y, z] = [32.5 - OX, 112 - OY, 41 - OZ];
  assert.deepEqual([0.25, 0.75].map((dz) => [0.25, 0.75].map((h) => body.solid(x, y + h, z + dz))), [[true, false], [true, true]]);
});

/** 1 秒に 60 コマで、しゃがんだまま (または立ったまま) 歩く */
const steps = (dx: number, dz: number, count: number, sneak: boolean) => {
  for (let i = 0; i < count; i++) {
    body.crouch(sneak);
    body.walk(dx, dz);
    body.sink(1 / 60);
    body.settle(1 / 60);
  }
};

test("4F の 2 つめの滝の裏は、しゃがむと通れる", () => {
  stand(14.5, 101.5, 34.5);
  steps(-0.05, 0, 100, false);
  assert.ok(body.x + OX > 12, "立ったままでは入れない");
  steps(-0.05, 0, 20, true);
  assert.ok(body.x + OX < 11.9 && body.x + OX > 10.9);
  assert.ok(Math.abs(body.eye - body.y - 1.27) < 0.01);
  // 穴の中でキーを離しても、立てない
  steps(0, 0, 30, false);
  assert.equal(body.low, true);
  steps(-0.05, 0, 40, false);
  assert.ok(body.x + OX < 10.8);
  assert.equal(body.low, false);
  assert.ok(Math.abs(body.eye - body.y - 1.62) < 0.01);
});

test("4F の 1 つめの滝の裏は、立ったまま通れる", () => {
  stand(40.5, 101.5, 42.5);
  steps(0, 0.05, 100, false);
  assert.ok(body.z + OZ > 47);
  assert.equal(body.low, false);
});

test("しゃがむと、足場のふちから落ちず、1 ブロックの段差を上らない", () => {
  // 2F の、x = 30 から先に床がないところ
  stand(28.5, 76, 48.5);
  steps(0.023, 0, 300, true);
  assert.ok(Math.abs(body.y + OY - 76) < 0.03);
  assert.ok(body.x + OX > 30 && body.x + OX < 30.3, `${body.x + OX}`);
  steps(0.05, 0, 60, false);
  assert.ok(body.y + OY < 75.5, "立つと落ちる");
  // 5F のかぼちゃの手前で止まり、立つと上に乗る
  stand(17.5, 121, 60.5);
  steps(0.05, 0, 40, true);
  assert.ok(body.x + OX < 19 && Math.abs(body.y + OY - 121) < 0.03);
  steps(0.05, 0, 20, false);
  assert.ok(Math.abs(body.y + OY - 122) < 0.03);
  // 階段は、しゃがんだままでも上れる
  stand(32.5, 112, 39.5);
  steps(0, 0.023, 480, true);
  assert.ok(Math.abs(body.y + OY - 121) < 0.1);
});
