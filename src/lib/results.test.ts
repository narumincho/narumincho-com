import assert from "node:assert/strict";
import { test } from "node:test";
import { eligible, rank, resultsOf } from "./results.ts";

const show = (no: number | string, name: string) => resultsOf(no).entries.find((e) => e.name === name)!.placings.map((p) => `${p.label ?? ""}${p.rank}/${p.of} ${p.amount}`);

test("同じ数の人は同じ順位", () => {
  assert.deepEqual([...rank([{ name: "a", amount: 5 }, { name: "b", amount: 9 }, { name: "c", amount: 5 }, { name: "d", amount: 1 }]).values()].map((r) => r.rank), [2, 1, 2, 4]);
});
test("賞金の対象外の人と、ずっと鬼だった人", () => {
  const data = { games: [{ start: 0, end: 100 }] };
  assert.equal(eligible(data, { name: "a", prize: 0, spans: [[20, 60, "oni"]] }), false);
  assert.equal(eligible(data, { name: "a", prize: 0, spans: [[-50, 100, "oni"]] }), true);
});
test("記録のとおりの順位になる", () => {
  assert.deepEqual(show("domino-map-art-2025", "MG42_"), ["1/9 2024"]);
  assert.deepEqual(show("domino-map-art-2025", "Tsubumame1"), ["9/9 225"]);
  assert.deepEqual(show("domino-map-art-2025", "HEISEIYUTO"), []);
  // 600 の人が 3 人いるので、580 の人は 4 位
  assert.deepEqual(show(1, "Falp06"), ["1/12 600"]);
  assert.deepEqual(show(1, "tyoumetu"), ["4/12 580"]);
  assert.deepEqual(show(14, "narumincho"), []);
  assert.deepEqual(show(18, "T_rex192"), ["1/5 597"]);
  assert.deepEqual(show(29, "Falp06"), ["1 回戦1/6 911", "2 回戦2/4 540"]);
  assert.deepEqual(show(38, "narumincho"), []);
});
