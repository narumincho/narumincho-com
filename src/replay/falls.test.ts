import assert from "node:assert/strict";
import { test } from "node:test";
import { heightAt } from "./falls.ts";

test("落ちるブロックの高さは、書いてあるところのあいだをまっすぐつなぐ", () => {
  const fall = [1, 10, 20, 100, 9, 0, 80, 4, 78, 8, 70];
  assert.equal(heightAt(fall, 0), 80);
  assert.equal(heightAt(fall, 2), 79);
  assert.equal(heightAt(fall, 4), 78);
  assert.equal(heightAt(fall, 6), 74);
  assert.equal(heightAt(fall, 8.5), 70);
});
