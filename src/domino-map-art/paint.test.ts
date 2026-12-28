import assert from "node:assert/strict";
import { test } from "node:test";
import { AREA, SIZE } from "./color.ts";
import { drawBox, drawLine, fillArea, History } from "./paint.ts";

const blank = (): Uint8Array => new Uint8Array(AREA);
const painted = (cells: Uint8Array) => cells.reduce((sum, value) => sum + (value > 0 ? 1 : 0), 0);

test("速く動かしても、線にすき間ができない", () => {
  const cells = blank();
  drawLine(cells, { x: 3, z: 5 }, { x: 40, z: 17 }, 1, 7);
  assert.equal(painted(cells), 38);
  for (let x = 3; x <= 40; x++) assert.ok(Array.from({ length: SIZE }, (_, z) => cells[z * SIZE + x]).includes(7));
  assert.equal(cells[5 * SIZE + 3], 7);
  assert.equal(cells[17 * SIZE + 40], 7);
});

test("太いペンは、はしからはみ出したところだけ塗らない", () => {
  const cells = blank();
  drawLine(cells, { x: 0, z: 0 }, { x: 0, z: 0 }, 3, 1);
  assert.equal(painted(cells), 4);
  drawLine(cells, { x: 60, z: 60 }, { x: 60, z: 60 }, 2, 1);
  assert.equal(painted(cells), 8);
});

test("四角は、どの角から引いても同じ", () => {
  const [a, b] = [blank(), blank()];
  drawBox(a, { x: 10, z: 20 }, { x: 14, z: 22 }, 2);
  drawBox(b, { x: 14, z: 20 }, { x: 10, z: 22 }, 2);
  assert.equal(painted(a), 15);
  assert.deepEqual(a, b);
  drawBox(a, { x: -5, z: -5 }, { x: 500, z: 500 }, 3);
  assert.ok(a.every((value) => value === 3));
});

test("塗りつぶしは、囲みの外に出ない", () => {
  const cells = blank();
  drawBox(cells, { x: 10, z: 10 }, { x: 20, z: 20 }, 1);
  drawBox(cells, { x: 11, z: 11 }, { x: 19, z: 19 }, 0);
  fillArea(cells, { x: 15, z: 15 }, 5);
  assert.equal(cells.filter((value) => value === 5).length, 81);
  fillArea(cells, { x: 0, z: 0 }, 6);
  assert.equal(cells.filter((value) => value === 6).length, AREA - 121);
});

test("元に戻す、やり直す", () => {
  const history = new History();
  let cells = blank();
  const draw = (value: number) => {
    const before = cells.slice();
    fillArea(cells, { x: 0, z: 0 }, value);
    history.record(before, cells);
  };
  draw(1);
  draw(2);
  draw(2);
  cells = history.undo(cells);
  assert.equal(cells[0], 1);
  cells = history.undo(cells);
  assert.equal(cells[0], 0);
  assert.equal(history.canUndo, false);
  cells = history.redo(cells);
  assert.equal(cells[0], 1);
  draw(3);
  assert.equal(history.canRedo, false);
  assert.equal(cells[0], 3);
});

test("直しかけの絵から始めても、直す前に戻せる", () => {
  const given = blank();
  const history = new History(given);
  assert.equal(history.canUndo, true);
  const back = history.undo(blank().fill(3));
  assert.deepEqual(back, given);
  // 戻した絵に塗っても、渡した絵は変わらない
  back.fill(5);
  assert.deepEqual(given, blank());
  assert.equal(history.canUndo, false);
  assert.equal(new History(undefined).canUndo, false);
});
