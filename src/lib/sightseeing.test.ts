import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { railwayTracks } from "../data/railway-tracks.ts";
import { sightseeingRoutes } from "../data/sightseeing-routes.ts";
import { numberSights, routeLines, timeText, videoUrl } from "./sightseeing.ts";

interface Place {
  slug: string;
  locations?: ReadonlyArray<{ x: number; z: number }>;
}
const places: ReadonlyArray<Place> = JSON.parse(readFileSync(new URL("../data/minecraft-places.json", import.meta.url), "utf8"));

test("引き返すところだけを、別の線にする", () => {
  assert.deepEqual(
    routeLines([
      { name: "A", x: 0, z: 0, at: 0 },
      { via: "B", x: 1, z: 0 },
      { via: "A", x: 0, z: 0, back: true },
      { name: "C", x: 0, z: 5, at: 9 },
      { name: "D", x: 9, z: 9, at: 10, back: true },
      { name: "線の外", x: 50, z: 50, at: 20, offRoute: true },
    ]),
    [
      { points: [[0, 0], [1, 0]], back: false },
      { points: [[1, 0], [0, 0]], back: true },
      { points: [[0, 0], [0, 5]], back: false },
      { points: [[0, 5], [9, 9]], back: true },
    ],
  );
});

test("鉄道に乗ったところは、線路の曲がり角を通る", () => {
  const track = railwayTracks["新フォレストピア 新町駅→新松島駅"].map(([x, z]) => [x, z]);
  assert.deepEqual(
    routeLines([
      { name: "A", x: 0, z: 0, at: 0 },
      { rail: "新フォレストピア 新町駅→新松島駅" },
      { name: "B", x: 300, z: 0, at: 1 },
      { rail: "新フォレストピア 新町駅→新松島駅", reverse: true },
    ]),
    [{ points: [[0, 0], ...track, [300, 0], ...track.toReversed()], back: false }],
  );
});

test("線路は、すべて順路で使っていて、続けて乗るところは端がそろっている", () => {
  const used = new Set<string>();
  for (const { stops } of sightseeingRoutes) {
    for (const [i, stop] of stops.entries()) {
      if (!("rail" in stop)) continue;
      used.add(stop.rail);
      const next = stops[i + 1];
      if (!next || !("rail" in next)) continue;
      const [line] = routeLines([stop]);
      const [nextLine] = routeLines([next]);
      const [x, z] = line!.points.at(-1)!;
      const [nextX, nextZ] = nextLine!.points[0]!;
      const distance = Math.hypot(nextX - x, nextZ - z);
      assert.ok(distance < 100, `${stop.rail} と ${next.rail} が ${Math.round(distance)} ブロック離れています`);
    }
  }
  assert.deepEqual([...used].sort(), Object.keys(railwayTracks).sort());
});

test("観光地は、前編から後編まで通しの番号で、動画の時刻の順に並ぶ", () => {
  const sights = numberSights(sightseeingRoutes);
  assert.deepEqual(sights.flat().map(({ no }) => no), sights.flat().map((_, i) => i + 1));
  for (const route of sights) {
    for (const [i, sight] of route.entries()) assert.ok(i === 0 || sight.at > route[i - 1]!.at, `${sight.name} の時刻が、前の観光地より早いです`);
  }
});

test("場所のページがある観光地は、登録した座標の近くにある", () => {
  for (const { name, place, x, z } of numberSights(sightseeingRoutes).flat()) {
    if (!place) continue;
    const locations = places.find(({ slug }) => slug === place)?.locations ?? [];
    const distance = Math.min(...locations.map((l) => Math.hypot(l.x - x, l.z - z)));
    assert.ok(distance < 300, `${name} が、${place} の座標から ${Math.round(distance)} ブロック離れています`);
  }
});

test("動画の時刻の URL と表記", () => {
  assert.equal(videoUrl("abc"), "https://www.youtube.com/watch?v=abc");
  assert.equal(videoUrl("abc", 65), "https://www.youtube.com/watch?v=abc&t=65s");
  assert.equal(timeText(65), "1:05");
  assert.equal(timeText(1200), "20:00");
});
