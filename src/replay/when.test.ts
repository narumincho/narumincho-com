import assert from "node:assert/strict";
import { test } from "node:test";
import { startOf, zipTime } from "../../scripts/replay/when.mjs";
import { whenOf } from "./when.ts";

test("録画の名前か zip の時刻から、始まりの日本時間を求める", () => {
  assert.equal(startOf("2025-01-01T00:04:13", "2025-01-01T00:04:14", 29892), "2024-12-31T23:39:18+09:00");
  assert.equal(startOf("2025-09-13T21:12:40-oni", "", 0), "2025-09-13T21:12:40+09:00");
  assert.equal(startOf("meikyu", zipTime((45 << 9) | (4 << 5) | 19, (20 << 11) | (51 << 5) | 24), 1200), "2025-04-19T20:50:48+09:00");
});
test("年をまたいでも、日本時間で出る", () => {
  assert.deepEqual(whenOf("2024-12-31T23:39:18+09:00", 0), ["2024-12-31", "23:39:18"]);
  assert.deepEqual(whenOf("2024-12-31T23:39:18+09:00", 24840), ["2025-01-01", "00:00:00"]);
});
