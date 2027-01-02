import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import zlib from "node:zlib";
import { readCells } from "../replay/data.ts";
import { World } from "../replay/world.ts";
import { Body } from "./body.ts";
import type { LabyrinthData } from "./data.ts";

const PLACES = path.join(import.meta.dirname, "../../public/replay/places");

for (const slug of fs.readdirSync(PLACES)) {
  const read = (name: string) => zlib.gunzipSync(fs.readFileSync(path.join(PLACES, slug, name)));
  const data: LabyrinthData = JSON.parse(read("data.bin").toString());

  test(`${slug}: 録画した人や、チャットが入っていない`, () => {
    const allowed: ReadonlySet<string> = new Set(["origin", "size", "view", "start", "palette", "events", "biome", "sky", "atlas", "maps", "frames", "paintings", "signs"]);
    assert.deepEqual(Object.keys(data).filter((key) => !allowed.has(key)), []);
    assert.deepEqual(fs.readdirSync(path.join(PLACES, slug)).filter((name) => name === "tracks.bin"), []);
  });

  test(`${slug}: 歩き始めるところに立てる`, () => {
    const bytes = new Uint8Array(read("world.bin"));
    const world = readCells(bytes, data.size);
    const body = new Body(new World({ data, world, biome: bytes.subarray(world.length * 2) }), data);
    assert.ok(data.start);
    const [x, y, z] = data.start;
    body.put(x - data.origin[0], y - data.origin[1], z - data.origin[2]);
    assert.equal(body.low, false);
    assert.equal(body.sink(0.1), false);
  });
}
