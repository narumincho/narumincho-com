import assert from "node:assert/strict";
import { test } from "node:test";
import { LANGS } from "../i18n/lang.ts";
import { signs } from "./labyrinth-blocks.ts";
import { ANIMALS, BEAMS, BRIDGE_SIGNS, bridgeSign, FIGURE_NAMES, iceLayer, labyrinthFigure, LAST_PASSWORD, ROUTES, walkable } from "./labyrinth-figures.ts";

test("道順は壁を通り抜けない", () => {
  for (const { name, y, points, gaps = [] } of ROUTES) {
    points.slice(1).forEach(([toX, toZ], i) => {
      const [x, z] = points[i]!;
      const steps = Math.ceil(Math.hypot(toX - x, toZ - z) * 4);
      for (let n = 0; n <= steps; n++) {
        const [a, b] = [x + ((toX - x) * n) / steps, z + ((toZ - z) * n) / steps];
        // 滝の裏の穴は、しゃがんで通る
        if (gaps.some(([gapX, gapZ]) => Math.hypot(a - gapX, b - gapZ) < 2)) continue;
        assert.ok(walkable(Math.floor(a), y, Math.floor(b)), `${name} の ${a}, ${b}`);
      }
    });
  }
});

test("動物は小さい順に並び、看板の文字と体長に合っている", () => {
  assert.equal(ANIMALS.map(({ letter }) => letter).join(""), "creatures");
  assert.deepEqual(ANIMALS.map(({ size }) => size), ANIMALS.map(({ size }) => size).toSorted((a, b) => a - b));
  const texts = signs.map(([, , , , , lines]) => lines.join(""));
  for (const { letter, name, size } of ANIMALS) assert.ok(texts.some((text) => text.startsWith(`${name[0]} ${letter}`) && text.includes(`${size}`)), name[0]);
});

test("氷塊は 12 個ずつ増えて 441 個", () => {
  const sizes = Array.from({ length: 9 }, (_, i) => iceLayer(i).size);
  assert.deepEqual(sizes, Array.from({ length: 9 }, (_, i) => 1 + i * 12));
  assert.equal(sizes.reduce((sum, size) => sum + size), 441);
});

test("向かい合うかぼちゃの組は、文字のところだけにある", () => {
  // 芝生の上のかぼちゃ 66 個が、余らずに組になる
  assert.equal(BEAMS.length, 33);
  for (const [[, a], [, b]] of BEAMS) assert.ok(a >= 60 && b <= 81);
});

test("片方だけ光っている看板を読むと nevergiveup", () => {
  const read = BRIDGE_SIGNS.map(bridgeSign);
  assert.equal(read.map(({ letter }) => letter).join(""), "bnaervxergeixbvpieufpish");
  for (const { top, bottom } of read) assert.ok(top !== undefined && bottom !== undefined);
  assert.equal(read.filter(({ top, bottom }) => top !== bottom).map(({ letter }) => letter).join(""), "nevergiveup");
});

test("6F のパスワード", () => {
  assert.equal(LAST_PASSWORD.map(([letter]) => letter).join(""), "thankyouforplaying");
});

test("どの図も、どの言語でも描ける", () => {
  for (const lang of LANGS) {
    for (const name of FIGURE_NAMES) {
      const html = labyrinthFigure(name, lang);
      assert.match(html, /^<figure class="labyrinth-figure">.*<\/figure>$/s, name);
      assert.doesNotMatch(html, /NaN|undefined/, name);
    }
  }
  assert.throws(() => labyrinthFigure("0f-map", "fr"));
});
