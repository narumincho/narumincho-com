import assert from "node:assert/strict";
import { test } from "node:test";
import type { SkyData } from "./data.ts";
import { burstOf } from "./fireworks.ts";
import { hazeOf, lookOf } from "./sky.ts";

const at = (time: number, more: Partial<SkyData> = {}): SkyData => ({ sky: 0x78a7ff, fog: 0xc0d8ff, time: [[0, time, 1]], rain: [], thunder: [], ...more });
const hex = (c: ReadonlyArray<number>) => c.slice(0, 3).map((v) => Math.round(v * 255));
const near = (a: ReadonlyArray<number>, b: ReadonlyArray<number>, gap: number) => a.every((v, i) => Math.abs(v - b[i]!) <= gap);

test("昼の空と地平線の色が、ドミノ倒しの動画と同じ", () => {
  const { sky, fog, stars } = lookOf(at(3000), 0);
  assert.ok(near(hex(sky), [0x7d, 0xa6, 0xff], 6), String(hex(sky)));
  assert.ok(near(hex(fog), [0xb5, 0xd1, 0xff], 4), String(hex(fog)));
  assert.equal(stars, 0);
});
test("真夜中の空は黒く、地平線は濃い紺で、星が出る", () => {
  const { sky, fog, stars, angle } = lookOf(at(18000), 0);
  assert.deepEqual(hex(sky), [0, 0, 0]);
  assert.ok(near(hex(fog), [6, 13, 19], 5), String(hex(fog)));
  assert.equal(stars, 0.5);
  assert.ok(Math.abs(angle - 0.5) < 0.01);
});
test("夕方は西、明け方は東の地平線だけが赤くなる", () => {
  for (const [time, side] of [[12800, -1], [23200, 1]] as const) {
    const look = lookOf(at(time), 0);
    assert.ok(look.glow[3] > 0.3);
    assert.ok(hazeOf(look, side)[0] > hazeOf(look, -side)[0] + 0.2);
    assert.deepEqual(hazeOf(look, -side), look.fog);
  }
  assert.equal(lookOf(at(6000), 0).glow[3], 0);
});
test("時刻は、進んでいるときだけ進む。雨の日は暗い", () => {
  assert.equal(lookOf(at(6000), 6000).angle, lookOf(at(12000), 0).angle);
  assert.equal(lookOf(at(6000, { time: [[0, 6000, 0]] }), 6000).angle, lookOf(at(6000), 0).angle);
  const wet = lookOf(at(6000, { rain: [[100, 0], [120, 1]] }), 200);
  assert.ok(wet.sky[2] < 0.7 && wet.lights === 0);
  assert.equal(lookOf(at(6000, { rain: [[100, 0], [120, 1]] }), 110).lights, 0.5);
});
test("花火の形ごとの火の粉の数と、広がる速さ", () => {
  const random = { next: () => 0.5, gauss: () => 0 };
  assert.deepEqual([0, 1, 2, 3, 4].map((s) => burstOf(s, random).length), [98, 386, 121, 265, 70]);
  assert.ok(burstOf(1, random).every((v) => Math.abs(Math.hypot(...v) - 0.5) < 1e-9));
});
