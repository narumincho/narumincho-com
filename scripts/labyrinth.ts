// 巨大迷宮の配布マップ (Java 版 1.17.1 のワールドの zip) を、サイトの 3D (/giant-labyrinth/3d/) のデータにする
//   node scripts/labyrinth.ts <ワールドの zip>
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";
import type { LabyrinthData, Sign } from "../src/labyrinth/data.ts";
import { Atlas, CELL, decode, PAD, PER } from "./replay/atlas.ts";
import { Blocks, type Entry } from "./replay/blocks.ts";
import { Reader, Zip } from "./replay/buffer.ts";
import { FACING, type Flat, flatten, frameFace } from "./replay/frame.ts";
import { loadMinecraft } from "./replay/minecraft.ts";

const ROOT = path.join(import.meta.dirname, "..");
const OUT = path.join(ROOT, "public/labyrinth");
/** 形とテクスチャを取り出す版。迷宮にあるブロックの見た目は 1.17.1 と変わらない */
const LOOKS_FROM = "1.21.4";
/** 1.17.1 のあとで変わったブロックの名前 */
const RENAMED: Readonly<Record<string, string>> = { grass: "short_grass" };
/** 残す範囲 [x0, y0, z0, x1, y1, z1)。この外には何も無い */
const [X0, Y0, Z0, X1, Y1, Z1] = [-16, 0, -16, 80, 232, 128];
const [NX, NZ] = [X1 - X0, Z1 - Z0];
const YAW: Readonly<Record<string, number>> = { south: 0, west: 90, north: 180, east: 270 };
/** 絵 1 枚で描けるアイテムのうち、テクスチャの名前がアイテムの名前と違うもの */
const ITEM_TEXTURES: Readonly<Record<string, string>> = { white_stained_glass_pane: "block/white_stained_glass", white_stained_glass: "block/white_stained_glass" };

const strip = (name: string) => name.replace(/^minecraft:/, "");

/** ファイルに保存した NBT。通信で使う形と違い、いちばん外に名前が付いている */
const readNbt = (bytes: Buffer): any => {
  const skip = 3 + bytes.readUInt16BE(1);
  return new Reader(Buffer.concat([bytes.subarray(0, 1), bytes.subarray(skip)])).nbt();
};

/** リージョンのファイルに入っているチャンクを順に読む */
function* readRegion(bytes: Buffer): Generator<any> {
  for (let i = 0; bytes.length > 0 && i < 1024; i++) {
    const at = (bytes.readUInt32BE(i * 4) >>> 8) * 4096;
    if (at === 0) continue;
    const body = bytes.subarray(at + 5, at + 4 + bytes.readUInt32BE(at));
    yield readNbt(bytes[at + 4] === 1 ? zlib.gunzipSync(body) : zlib.inflateSync(body));
  }
}

/** 看板の 1 行 (JSON の文章) の、文字だけ */
const plain = (text: unknown): string => {
  if (typeof text === "string") return text;
  if (Array.isArray(text)) return text.map(plain).join("");
  if (typeof text !== "object" || text === null) return "";
  return ("text" in text ? plain(text.text) : "") + ("extra" in text ? plain(text.extra) : "");
};

const [file] = process.argv.slice(2);
if (!file) throw new Error("使い方: node scripts/labyrinth.ts <ワールドの zip>");
const zip = new Zip(file);
const regions = (folder: string) => zip.names().filter((name) => name.includes(`/${folder}/`) && name.endsWith(".mca")).flatMap((name) => [...readRegion(zip.read(name))]);

const mc = loadMinecraft(LOOKS_FROM, path.join(ROOT, "node_modules/.cache/replay"));
const atlas = new Atlas();
const white = atlas.tile(Buffer.alloc(1024, 255));
const blocks = new Blocks(mc, atlas);

const inside = (x: number, y: number, z: number) => x >= X0 && x < X1 && y >= Y0 && y < Y1 && z >= Z0 && z < Z1;

// ---- ブロックと看板
/** 見えない (air) は 0 */
const palette: (Entry | null)[] = [null];
/** ブロックの状態 → パレットの番号 */
const indexes = new Map<string, number>();
const lookOf = async (name: string, props: Record<string, string>): Promise<number> => {
  const key = JSON.stringify([name, props]);
  const known = indexes.get(key);
  if (known !== undefined) return known;
  const entry = await blocks.entry({ name, props });
  if (entry) palette.push(entry);
  indexes.set(key, entry ? palette.length - 1 : 0);
  return indexes.get(key)!;
};
const world = new Uint16Array(NX * NZ * (Y1 - Y0));
const signs: Sign[] = [];
for (const { Level: chunk } of regions("region")) {
  const [cx, cz] = [chunk.xPos * 16, chunk.zPos * 16];
  if (!inside(cx, Y0, cz)) continue;
  /** 看板の向きを調べるために取っておく */
  const states = new Map<number, ReadonlyArray<any>>();
  const at = (x: number, y: number, z: number) => states.get(y >> 4)?.[((y & 15) << 8) | ((z & 15) << 4) | (x & 15)];
  for (const { Y, Palette, BlockStates } of chunk.Sections) {
    if (!Palette || Y < 0) continue;
    const bits = Math.max(4, 32 - Math.clz32(Palette.length - 1));
    const per = Math.floor(64 / bits);
    const looks: number[] = [];
    for (const { Name, Properties } of Palette) looks.push(await lookOf(RENAMED[strip(Name)] ?? strip(Name), Properties ?? {}));
    const section = Array.from({ length: 4096 }, (_, i): number => Number(BigInt.asUintN(bits, BlockStates[Math.floor(i / per)] >> BigInt((i % per) * bits))));
    states.set(Y, section.map((v) => Palette[v]));
    section.forEach((v, i) => {
      const [x, y, z] = [cx + (i & 15), Y * 16 + (i >> 8), cz + ((i >> 4) & 15)];
      if (inside(x, y, z)) world[((y - Y0) * NZ + (z - Z0)) * NX + (x - X0)] = looks[v]!;
    });
  }
  for (const e of chunk.TileEntities) {
    if (strip(e.id) !== "sign") continue;
    const lines = [1, 2, 3, 4].map((i) => plain(JSON.parse(e[`Text${i}`])).trim());
    if (lines.every((line) => line === "")) continue;
    const { rotation, facing } = at(e.x, e.y, e.z).Properties;
    const yaw = facing ? YAW[facing]! : Number(rotation) * 22.5;
    // 板の置き方は blocks.ts の看板と同じ。文字は板のすぐ前に出す
    const [height, depth] = facing ? [0.5208, -0.39] : [0.8333, 0.0475];
    const a = (yaw * Math.PI) / 180;
    const place = [e.x - X0 + 0.5 - depth * Math.sin(a), e.y - Y0 + height, e.z - Z0 + 0.5 + depth * Math.cos(a)].map((v) => Math.round(v * 1e4) / 1e4);
    signs.push([place[0]!, place[1]!, place[2]!, yaw, e.Color, lines]);
  }
}
// 上の空いているところは切る
const NY = Math.ceil((world.findLastIndex((v) => v !== 0) + 1) / (NX * NZ)) + 1;
const cells = world.subarray(0, NX * NY * NZ);

// ---- 額縁と絵画。動物・防具立て・落ちている本は出さない
const frames: Flat[] = [];
const tileOf = async (texture: string) => {
  const img = await blocks.image(texture);
  if (!img) throw new Error(`${texture} がありません`);
  return atlas.tile(blocks.square(img));
};
const paintings: { at: ReadonlyArray<number>; sheet: ReturnType<Atlas["sheet"]> }[] = [];
const frameBack = await tileOf("block/item_frame");
for (const { Entities } of regions("entities")) {
  for (const e of Entities) {
    if (!inside(e.TileX ?? Infinity, e.TileY, e.TileZ)) continue;
    const at = [e.TileX - X0, e.TileY - Y0, e.TileZ - Z0] as const;
    if (strip(e.id) === "item_frame") {
      const { shade, quad } = frameFace([...at], FACING[e.Facing]!);
      frames.push([shade, frameBack, quad(0.375, 0.04, 0), [2 / 16, 14 / 16]]);
      if (e.Item) {
        const id = strip(e.Item.id);
        frames.push([shade, await tileOf(ITEM_TEXTURES[id] ?? `item/${id}`), quad(0.25, 0.06, e.ItemRotation), [0, 1]]);
      }
    } else if (strip(e.id) === "painting") {
      const name = `painting/${strip(e.Motive)}`;
      const img = await blocks.image(name);
      if (!img) throw new Error(`${name} がありません`);
      // 向きは 0 から南・西・北・東。ビューアーでは 2 から北・南・西・東
      paintings.push({ at: [...at, [3, 4, 2, 5][e.Facing]!, img.w / 16, img.h / 16], sheet: atlas.sheet(name, img) });
    }
  }
}
const paintingBack = await tileOf("painting/back");

// ---- 草の色。迷宮はどこも平原
const colormap = async (name: string) => {
  const { data } = await decode(mc.asset.read(`textures/colormap/${name}.png`));
  const [temperature, humidity] = [0.8, 0.4 * 0.8];
  const o = (Math.floor((1 - humidity) * 255) * 256 + Math.floor((1 - temperature) * 255)) * 4;
  return [...data.subarray(o, o + 3)];
};
const grass = await colormap("grass");
const side = Buffer.from((await decode(mc.asset.read("textures/block/grass_block_side.png"))).data);
const over = await decode(mc.asset.read("textures/block/grass_block_side_overlay.png"));
for (let i = 0; i < 1024; i += 4) if (over.data[i + 3]! > 127) for (let k = 0; k < 3; k++) side[i + k] = (over.data[i + k]! * grass[k]!) / 255;
const grassSide = atlas.tile(side);

// ---- 書き出し
atlas.layout();
const dims: [number, number, number] = [Math.ceil(NX / 4), Math.ceil(NZ / 4), Math.ceil(NY / 4)];
const data: LabyrinthData = {
  origin: [X0, Y0, Z0],
  size: [NX, NY, NZ],
  palette: palette.map((entry) => {
    const finished = blocks.finish(entry);
    if (!finished) return null;
    // 水だけは、面ごとに分けずに 1 つの数。ビューアーは使わない
    const { tm, ...rest } = finished;
    return typeof tm === "object" ? { ...rest, tm } : rest;
  }),
  events: [],
  biome: { dims, tint: [[grass, await colormap("foliage"), [0x3f, 0x76, 0xe4]]] },
  atlas: { w: atlas.w, h: atlas.h, cell: CELL, pad: PAD, per: PER, white, gside: [grassSide] },
  frames: flatten(frames, (tile, s, t, [a, b]) => atlas.uv({ tile }, (a + s * (b - a)) * 16, (a + t * (b - a)) * 16)),
  paintings: { back: atlas.uv({ tile: paintingBack }, 0, 0), list: paintings.map(({ at, sheet }) => [...at, sheet.x, sheet.y, sheet.img.w, sheet.img.h]) },
  signs,
};
const gz = (body: Buffer | string) => zlib.gzipSync(body, { level: 9 });
const bytes = Buffer.from(cells.buffer, cells.byteOffset, cells.byteLength);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "world.bin"), gz(Buffer.concat([bytes.filter((_, i) => i % 2 === 0), bytes.filter((_, i) => i % 2 === 1), Buffer.alloc(dims[0] * dims[1] * dims[2])])));
fs.writeFileSync(path.join(OUT, "data.bin"), gz(JSON.stringify(data)));
fs.writeFileSync(path.join(OUT, "blocks.webp"), await sharp(await atlas.png()).webp({ lossless: true, exact: true, effort: 6 }).toBuffer());
const total = fs.readdirSync(OUT).reduce((sum, name) => sum + fs.statSync(path.join(OUT, name)).size, 0);
console.log(`${NX}x${NY}x${NZ} 見た目 ${palette.length} 看板 ${signs.length} 額縁 ${frames.length} 絵画 ${paintings.length} ${(total / 1e6).toFixed(2)}MB`);
if (blocks.missing.size) console.log(`見つからない: ${[...blocks.missing].join(", ")}`);
