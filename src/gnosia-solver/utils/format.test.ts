import assert from "node:assert/strict";
import { test } from "node:test";
import { formatWithSpaces } from "./format.ts";

test("formatWithSpaces - 3桁ごとにスペースで区切る", () => {
  assert.deepEqual(formatWithSpaces(0), "0");
  assert.deepEqual(formatWithSpaces(304), "304");
  assert.deepEqual(formatWithSpaces(1000), "1 000");
  assert.deepEqual(formatWithSpaces(908107200), "908 107 200");
  assert.deepEqual(formatWithSpaces(-12345), "-12 345");
});
