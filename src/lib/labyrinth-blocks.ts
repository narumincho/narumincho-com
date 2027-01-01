// 巨大迷宮の 3D のデータ (public/labyrinth/) を、ビルドやテストのときにファイルから読む。座標はゲームの中と同じ
import fs from "node:fs";
import zlib from "node:zlib";
import type { Labyrinth, LabyrinthData } from "../labyrinth/data.ts";
import { type PaletteEntry, readCells } from "../replay/data.ts";

const read = (name: string) => zlib.gunzipSync(fs.readFileSync(new URL(`../../public/labyrinth/${name}`, import.meta.url)));

const data: LabyrinthData = JSON.parse(read("data.bin").toString());
const bytes = read("world.bin");
const cells = readCells(bytes, data.size);

/** 3D の画面が読むのと同じもの。座標は、範囲の端からの位置 */
export const labyrinth: Labyrinth = { data, world: cells, biome: bytes.subarray(cells.length * 2) };

/** 看板。データの中では、範囲の端からの位置になっている */
export const signs: LabyrinthData["signs"] = data.signs.map(([x, y, z, yaw, color, lines]) => [x + data.origin[0], y + data.origin[1], z + data.origin[2], yaw, color, lines]);

/** そこにあるブロック。空気なら undefined */
export const blockAt = (x: number, y: number, z: number): PaletteEntry | undefined => {
  const [nx, ny, nz] = data.size;
  const [ix, iy, iz] = [Math.floor(x) - data.origin[0], Math.floor(y) - data.origin[1], Math.floor(z) - data.origin[2]];
  if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) return;
  return data.palette[cells[(iy * nz + iz) * nx + ix]!] ?? undefined;
};
