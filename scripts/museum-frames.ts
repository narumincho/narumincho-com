// 地上絵博物館を撮った Flashback の録画 (隠れ鬼ではないもの) から、src/data/map-art-museum.ts で recording にその日付を書いた地上絵の、額縁と絵を取り出す
//   node scripts/museum-frames.ts 2026-12-31 <録画の zip>
// public/museum/<日付>/ の frames.json と maps.webp を作り直す
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { MUSEUM_FLOORS } from "../src/data/map-art-museum.ts";
import { type Frame, holds, type Side } from "../src/lib/museum.ts";
import { readFlashback } from "./replay/flashback.ts";
import { drawMaps } from "./replay/map-colors.ts";
import { loadIds } from "./replay/minecraft.ts";

const ROOT = path.join(import.meta.dirname, "..");
/** 額縁の向きの番号の順 */
const SIDES: ReadonlyArray<Side> = ["down", "up", "north", "south", "west", "east"];

const [date, file] = process.argv.slice(2);
if (!date || !file) throw new Error("使い方: node scripts/museum-frames.ts <日付> <録画の zip>");
const works = MUSEUM_FLOORS.flatMap((floor) => floor.works).filter((work) => work.recording === date);
if (works.length === 0) throw new Error(`recording が ${date} の地上絵がありません`);

const { frames, maps } = readFlashback(file, (version) => loadIds(version, path.join(ROOT, "node_modules/.cache/replay")));
const found = [...frames.values()].flatMap((f) => {
  const [x, y, z] = [Math.floor(f.x), Math.floor(f.y), Math.floor(f.z)];
  const id: unknown = f.item?.components.map_id;
  const side = SIDES[f.facing];
  if (typeof id !== "number" || !side || !works.some((work) => holds(work, { x, y, z }))) return [];
  const map = maps.get(id);
  if (!map) throw new Error(`額縁 ${x}, ${y}, ${z} の地図 ${id} の絵が、録画にありません`);
  if (f.rotation % 2 !== 0) throw new Error(`額縁 ${x}, ${y}, ${z} の絵は横に倒れています`);
  return [{ x, y, z, side, turned: f.rotation % 4 === 2, map }];
});
for (const work of works) if (!found.some((f) => holds(work, f))) throw new Error(`地上絵 ${work.no} の額縁が、録画にありません`);

const columns = Math.ceil(Math.sqrt(found.length));
const { data, width, height } = drawMaps(found.map(({ map }) => map), columns);
const list = found.map(({ map: _, ...frame }, k): Frame => ({ ...frame, image: [(k % columns) * 128, Math.floor(k / columns) * 128] }));
const out = path.join(ROOT, "public/museum", date);
fs.mkdirSync(out, { recursive: true });
await sharp(data, { raw: { width, height, channels: 4 } }).webp({ lossless: true, effort: 6 }).toFile(path.join(out, "maps.webp"));
fs.writeFileSync(path.join(out, "frames.json"), `${JSON.stringify({ width, height, frames: list }, null, 2)}\n`);
console.log(`${path.relative(ROOT, out)}: 額縁 ${list.length}`);
