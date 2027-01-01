import assert from "node:assert/strict";
import { test } from "node:test";
import { i18n } from "../i18n/lang.ts";
import { blockAt, signs } from "../lib/labyrinth-blocks.ts";
import { floorsIn } from "./floors.ts";

const floors = floorsIn(i18n("/"));

test("どのフロアも、歩き始めるところに床があり、体が入る", () => {
  for (const { id, start: [x, y, z] } of floors) {
    assert.match(blockAt(x, y - 1, z)?.k ?? "", /^[ftl]$/, `${id} の床`);
    assert.equal(blockAt(x, y, z) ?? null, null, `${id} の足元`);
    assert.equal(blockAt(x, y + 1, z) ?? null, null, `${id} の頭`);
  }
});

test("フロアは下から順に並び、歩き始めるところがそのフロアの高さにある", () => {
  for (const [i, { id, base, start: [, y] }] of floors.entries()) {
    const next = floors[i + 1];
    if (next) assert.ok(base < next.base, id);
    assert.ok(y + 0.5 >= base && y + 0.5 < (next?.base ?? Infinity), `${id} の高さ`);
  }
});

test("看板の文字が入っている", () => {
  const texts = signs.map(([, , , , , lines]) => lines.join("\n"));
  assert.ok(texts.some((text) => text.includes("天に従い\n正しい道を進め")));
  assert.ok(texts.some((text) => text.includes("プリズマリンの迷宮")));
});
