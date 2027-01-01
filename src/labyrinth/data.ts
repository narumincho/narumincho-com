// 巨大迷宮の 3D のデータ (scripts/labyrinth.ts が public/labyrinth/ に書き出したもの) を読む
import { readCells, reader, type ReplayData } from "../replay/data.ts";
import type { WorldSource } from "../replay/world.ts";

/** 看板。[文字の面のまんなかの x, y, z, 向き (度。0 が南で、西まわり), 文字の色, 4 行の文] */
export type Sign = [x: number, y: number, z: number, yaw: number, color: string, lines: ReadonlyArray<string>];

export type LabyrinthData = WorldSource["data"] & Pick<ReplayData, "origin"> & { signs: ReadonlyArray<Sign> };

export interface Labyrinth extends WorldSource {
  data: LabyrinthData;
}

export const loadLabyrinth = async (base: string, progress: (bytes: number) => void): Promise<Labyrinth> => {
  const get = reader(base, progress);
  const [json, bytes] = await Promise.all([get("data.bin"), get("world.bin")]);
  const data: LabyrinthData = JSON.parse(new TextDecoder().decode(json));
  const world = readCells(bytes, data.size);
  return { data, world, biome: bytes.subarray(world.length * 2) };
};
