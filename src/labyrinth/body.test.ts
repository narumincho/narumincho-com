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
