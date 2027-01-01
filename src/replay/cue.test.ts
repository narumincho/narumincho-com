import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraAt, cameraKeys, EYE } from "../../scripts/replay/camera-path.ts";
import { type Cue, cueAt, toFilm, toTick } from "./cue.ts";

const cues: ReadonlyArray<Cue> = [{ at: 180, a: 400, b: 1400, rate: 5 }, { at: 190, a: 5000, b: 6000, rate: 1 }];

test("早送りの区間でも、動画と録画の時刻が行き来できる", () => {
  assert.equal(toFilm(cues, 900), 185);
  assert.equal(toTick(cues, 185), 900);
  assert.equal(toFilm(cues, 5020), 191);
  assert.equal(toTick(cues, 191), 5020);
});
test("動画に無い時刻", () => {
  assert.equal(toFilm(cues, 2000), undefined);
  assert.equal(cueAt(cues, 0), undefined);
  assert.equal(toTick(cues, 10), 400);
});
test("カメラは、キーフレームのところを必ず通る", () => {
  const keys = [[0, 0, 60, 0, 170, 0], [10, 4, 61, 0, -170, 10], [40, 9, 65, 3, -120, 20], [45, 9, 65, 3, -100, 5]];
  for (const [t, x, y, z] of keys) assert.deepEqual(cameraAt(keys, t!).slice(0, 3), [x, y! + EYE, z]);
  assert.deepEqual(cameraAt(keys, 99), cameraAt(keys, 45));
  // 180 度をまたいで、短いほうへ回る
  const line = cameraKeys(keys, 0, 45);
  for (let i = 1; i < line.length; i++) assert.ok(Math.abs(line[i]![4]! - line[i - 1]![4]!) < 90);
});
