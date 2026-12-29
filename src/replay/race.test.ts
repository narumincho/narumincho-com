import assert from "node:assert/strict";
import { test } from "node:test";
import { castsOf, presence } from "../../scripts/replay/starring.mjs";
import type { ReplayData, Shot } from "./data.ts";
import { castAt, lapsOf } from "./race.ts";

test("登り始めてから数え、着いたら止まり、競争のあとは出さない", () => {
  const data = {
    arrivals: [[300, 0]],
    games: [{ start: 0, end: 1000 }, { start: 2000, end: 2100 }],
    players: [{ name: "a" }, { name: "b" }],
    rows: [{ name: "a", prize: 50, spans: [[100, 300, "climb"]] }, { name: "b", spans: [] }],
  } as unknown as ReplayData;
  const [a, b] = lapsOf(data)!;
  assert.equal(a!(99), undefined);
  assert.deepEqual(a!(160), { seconds: 3 });
  assert.deepEqual(a!(900), { seconds: 10, prize: 50 });
  assert.equal(a!(1000), undefined);
  assert.equal(a!(2050), undefined);
  assert.equal(b!(160), undefined);
  assert.equal(lapsOf({ ...data, arrivals: undefined } as unknown as ReplayData), undefined);
});
test("写っている人を、カメラの向きから決める", () => {
  // yaw 0 は +z を向く。+x は画面の左
  assert.ok(presence([0, 1, 0, 0, 0], [0, 0, 10]) > 0.9);
  assert.equal(presence([0, 1, 0, 0, 0], [0, 0, -10]), 0);
  assert.equal(presence([0, 1, 0, 0, 0], [30, 0, 10]), 0);
  assert.ok(presence([0, 21, 0, 0, 90], [0, 0, 0]) > 0.7);
  const still = (x: number, z: number) => ({ x: Array(801).fill(x), y: Array(801).fill(0), z: Array(801).fill(z), f: Array(801).fill(1) });
  // 400 で振り返る
  const keys = [[0, 0, 0, 0, 0, 0], [399, 0, 0, 0, 0, 0], [400, 0, 0, 0, 180, 0], [800, 0, 0, 0, 180, 0]];
  const casts = castsOf(keys, [still(0, 10), still(0, -10)], 0, 800);
  assert.deepEqual(casts, [[0, [0]], [400, [1]]]);
  assert.deepEqual(castAt({ a: 0, b: 800, panes: [], casts } as Shot, 500), [1]);
});
