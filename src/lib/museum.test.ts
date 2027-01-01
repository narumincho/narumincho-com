import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { MUSEUM_FLOORS } from "../data/map-art-museum.ts";
import { floorPlan, framesOf, holds, MUSEUM_AREA, museumPictures, museumVariants, pinsOf, recordedFrames } from "./museum.ts";

for (const floor of MUSEUM_FLOORS) {
  test(`${floor.floor}: 第${floor.replay}回のリプレイと、そのあとの録画の額縁に、地上絵が 1 つずつ合う`, () => {
    const recordings: ReadonlySet<string> = new Set(floor.works.flatMap(({ recording }) => recording ?? []));
    // リプレイでは絵が空白の額縁は、録画のほうだけを数える
    const replayed = framesOf(floor.replay).filter((frame) => !floor.works.some((work) => work.recording && holds(work, frame)));
    const frames = [...replayed, ...[...recordings].flatMap((date) => recordedFrames(date).frames)].filter(({ y }) => y >= floor.y[0] && y <= floor.y[1]);
    for (const frame of frames) {
      assert.equal(floor.works.filter((work) => holds(work, frame)).length, 1, `額縁 ${frame.x}, ${frame.y}, ${frame.z}`);
    }
    for (const { no, from, to = from } of floor.works) {
      const count = from.reduce((n, v, i) => n * (Math.abs(v - to[i]!) + 1), 1);
      assert.equal(frames.filter((frame) => holds({ no, from, to }, frame)).length, count, `地上絵 ${no}`);
    }
  });

  test(`${floor.floor}: 地上絵の記録と、階と枚数が合う`, () => {
    for (const { no, from, to = from } of floor.works) {
      const text = fs.readFileSync(`src/content/chijoe/${no}.md`, "utf8");
      assert.equal(text.match(/^floor: "(.*)"$/m)?.[1], floor.floor, `地上絵 ${no}`);
      const count = from.reduce((n, v, i) => n * (Math.abs(v - to[i]!) + 1), 1);
      assert.equal(Number(text.match(/^maps: (\d+)$/m)?.[1]), count, `地上絵 ${no}`);
    }
  });

  test(`${floor.floor}: 絵どうしは重ならず、地図からはみ出さない`, () => {
    const pins = pinsOf(floor);
    for (const [i, a] of pins.entries()) {
      assert.ok(a.x - a.width / 2 > -0.01 && a.x + a.width / 2 < MUSEUM_AREA.width + 0.01, `地上絵 ${a.work.no}`);
      assert.ok(a.y - a.height / 2 > -0.01 && a.y + a.height / 2 < MUSEUM_AREA.height + 0.01, `地上絵 ${a.work.no}`);
      for (const b of pins.slice(i + 1)) {
        const overlap = Math.min((a.width + b.width) / 2 - Math.abs(a.x - b.x), (a.height + b.height) / 2 - Math.abs(a.y - b.y));
        assert.ok(overlap < 0.05, `地上絵 ${a.work.no} と ${b.work.no}`);
      }
    }
  });
}

test("地上絵のページには、少しだけ違う絵も出す", () => {
  const variants = museumVariants(MUSEUM_FLOORS);
  // 畳 (12 枚とも同じ), Happy Birthday !!! (2 種類), Merry Christmas (2 x 2 で 1 つの絵)
  assert.deepEqual([12, 52, 57].map((no) => variants.get(no)?.length), [1, 2, 1]);
});

test("本の直すところは、本文では直してある", () => {
  for (const name of fs.readdirSync("src/content/chijoe")) {
    const text = fs.readFileSync(`src/content/chijoe/${name}`, "utf8");
    const fixes: ReadonlyArray<{ page?: number; from: string; to: string }> = JSON.parse(text.match(/^bookFixes: (.*)$/m)?.[1] ?? "[]");
    const pages = [...text.matchAll(/^```book\n([\s\S]*?)^```$/gm)].map(([, page]) => page!);
    for (const { page, from, to } of fixes) {
      if (page === undefined) continue;
      assert.ok(pages[page - 1]?.includes(to), `${name} の ${page} ページに「${to}」がありません`);
      assert.ok(!pages[page - 1]!.replaceAll(to, "").includes(from), `${name} の ${page} ページに「${from}」が残っています`);
    }
  }
});

test("間取りは PNG になる", () => {
  for (const floor of MUSEUM_FLOORS) {
    const png = Buffer.from(floorPlan(floor).split(",")[1]!, "base64");
    assert.equal(png.toString("latin1", 1, 4), "PNG");
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [MUSEUM_AREA.width, MUSEUM_AREA.height]);
  }
});

test("一覧の絵は、同じ絵を並べているものだけ 1 枚にする", () => {
  const pictures = museumPictures(MUSEUM_FLOORS);
  const shape = (no: number) => [pictures.get(no)?.columns, pictures.get(no)?.images.length];
  assert.equal(pictures.size, 58);
  // 畳, 神森神社の御札 (縦に 3 枚), Merry Christmas (2 x 2), AR15ポスター (横に 2 枚)
  assert.deepEqual([12, 11, 57, 65].map(shape), [[1, 1], [1, 3], [2, 4], [2, 2]]);
});
