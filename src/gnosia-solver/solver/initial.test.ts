import assert from "node:assert/strict";
import { test } from "node:test";
import { GnosiaSolver } from "./solver.ts";
import { DEFAULT_SETTINGS } from "../state/session.ts";

test("GnosiaSolver - 15人初期状態（イベント0件）で破綻しないか検証", () => {
  const solver = new GnosiaSolver(DEFAULT_SETTINGS, []);
  const startTime = performance.now();
  const result = solver.solve();
  const duration = performance.now() - startTime;
  console.log(
    `Execution time: ${duration}ms, worlds: ${result.totalPossibleWorlds}, contradiction: ${result.hasContradiction}`,
  );
  assert.deepEqual(result.hasContradiction, false);
});
