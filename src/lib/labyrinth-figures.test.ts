import assert from "node:assert/strict";
import { test } from "node:test";
import { LANGS } from "../i18n/lang.ts";
import { Body } from "../labyrinth/body.ts";
import { World } from "../replay/world.ts";
import { labyrinth, signs } from "./labyrinth-blocks.ts";
import { ANIMALS, BEAMS, BRIDGE_SIGNS, bridgeSign, FIGURE_NAMES, iceLayer, labyrinthFigure, LAST_PASSWORD, ROUTES } from "./labyrinth-figures.ts";

test("道順のとおりに歩ける", () => {
  const [OX, OY, OZ] = labyrinth.data.origin;
  const body = new Body(new World(labyrinth), labyrinth.data);
  for (const { name, y, points, gaps = [] } of ROUTES) {
    const [start] = points;
    body.put(start![0] - OX, y - OY, start![1] - OZ);
    for (const [toX, toZ] of points.slice(1)) {
      const [x, z] = [body.x + OX, body.z + OZ];
      const steps = Math.ceil(Math.hypot(toX - x, toZ - z) * 10);
      for (let n = 0; n < steps; n++) {
        // 滝の裏の穴は、しゃがんで通る
        body.crouch(gaps.some(([gapX, gapZ]) => Math.hypot(body.x + OX - gapX, body.z + OZ - gapZ) < 2));
        body.walk((toX - x) / steps, (toZ - z) / steps);
        for (let i = 0; i < 60 && body.sink(1 / 60); i++);
      }
      const [endX, endZ] = [body.x + OX, body.z + OZ];
      assert.ok(Math.hypot(endX - toX, endZ - toZ) < 0.05, `${name}: ${toX}, ${toZ} へ行く途中、${endX.toFixed(1)}, ${endZ.toFixed(1)} で止まる`);
    }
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
