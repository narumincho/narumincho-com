// Litematica の設計図 (.litematic) を作る。中身は、gzip で縮めた NBT。
// 形式は、読み込む側のコードに合わせた:
// https://github.com/sakura-ryoko/litematica の LitematicaSchematic.java、SchematicMetadata.java、LitematicaBitArray.java
import type { Block, PlacedBlock } from "./blocks.ts";

/**
 * 設計図の形式の番号と、ブロックの名前の版 (Minecraft 1.20.4)。
 * Litematica は、自分より古い形式を読み込めるが、新しい形式は読み込めない。
 * 6 は 1.20.4 までの形式で、いまの Litematica が古い版に向けて書き出すときも、この 2 つの番号を使う
 */
const SCHEMATIC_VERSION = 6;
const DATA_VERSION = 3700;

type Nbt =
  | { readonly type: "int"; readonly value: number }
  | { readonly type: "long"; readonly value: number }
  | { readonly type: "string"; readonly value: string }
  | { readonly type: "list"; readonly value: ReadonlyArray<Nbt> }
  | { readonly type: "compound"; readonly value: Readonly<Record<string, Nbt>> }
  /** 大きいほうの桁から並べたバイト列 */
  | { readonly type: "longArray"; readonly value: Uint8Array };

const TAG_IDS = { int: 3, long: 4, string: 8, list: 9, compound: 10, longArray: 12 } as const;

const int = (value: number): Nbt => ({ type: "int", value });
const long = (value: number): Nbt => ({ type: "long", value });
const string = (value: string): Nbt => ({ type: "string", value });
const list = (value: ReadonlyArray<Nbt>): Nbt => ({ type: "list", value });
const compound = (value: Readonly<Record<string, Nbt>>): Nbt => ({ type: "compound", value });
const xyz = (x: number, y: number, z: number): Nbt => compound({ x: int(x), y: int(y), z: int(z) });

const writeNbt = (root: Nbt): Uint8Array<ArrayBuffer> => {
  const parts: Uint8Array[] = [];
  const number = (size: 1 | 2 | 4 | 8, value: number) => {
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    if (size === 1) view.setUint8(0, value);
    else if (size === 2) view.setUint16(0, value);
    else if (size === 4) view.setInt32(0, value);
    else view.setBigInt64(0, BigInt(value));
    parts.push(bytes);
  };
  /** Java の UTF (NUL と、U+10000 からの文字だけがふつうの UTF-8 と違う)。それを使わない文字だけを書く */
  const text = (value: string) => {
    const bytes = new TextEncoder().encode(value.replace(/[\0\u{10000}-\u{10ffff}]/gu, "?"));
    number(2, bytes.length);
    parts.push(bytes);
  };
  const payload = (tag: Nbt) => {
    switch (tag.type) {
      case "int":
        return number(4, tag.value);
      case "long":
        return number(8, tag.value);
      case "string":
        return text(tag.value);
      case "list":
        number(1, tag.value[0] ? TAG_IDS[tag.value[0].type] : 0);
        number(4, tag.value.length);
        return tag.value.forEach(payload);
      case "compound":
        for (const [name, child] of Object.entries(tag.value)) {
          number(1, TAG_IDS[child.type]);
          text(name);
          payload(child);
        }
        return number(1, 0);
      case "longArray":
        number(4, tag.value.length / 8);
        parts.push(tag.value);
    }
  };
  number(1, TAG_IDS[root.type]);
  text("");
  payload(root);

  const bytes = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
};

const stateKey = ({ id, properties }: Block): string => JSON.stringify([id, properties]);

/** 高さ from から height 段の範囲を、設計図の 1 つの領域にする */
const region = (blocks: ReadonlyArray<PlacedBlock>, size: number, from: number, height: number, origin: number): Nbt => {
  /** 0 番は必ず空気 */
  const palette: Block[] = [{ id: "air" }];
  const numbers = new Map<string, number>();
  const cells = new Uint8Array(size * size * height);
  for (const { x, y, z, block } of blocks) {
    if (y < from || y >= from + height) continue;
    const key = stateKey(block);
    let n = numbers.get(key);
    if (n === undefined) {
      n = palette.length;
      numbers.set(key, n);
      palette.push(block);
    }
    cells[((y - from) * size + z) * size + x] = n;
  }
  // 1 マスを bits 桁の 2 進数にして、64 桁の区切りをまたいですき間なく詰める。先のマスが、下の桁に入る
  const bits = Math.max(2, 32 - Math.clz32(palette.length - 1));
  const longs = new Uint8Array(Math.ceil((cells.length * bits) / 64) * 8);
  for (let i = 0; i < cells.length; i++) {
    const value = cells[i]!;
    if (value === 0) continue;
    for (let k = 0; k < bits; k++) {
      if (((value >> k) & 1) === 0) continue;
      const bit = i * bits + k;
      // バイト列は、64 桁ごとに大きいほうの桁から並ぶ
      const byte = (bit >> 3) ^ 7;
      longs[byte]! |= 1 << (bit & 7);
    }
  }
  return compound({
    Position: xyz(0, from - origin, 0),
    Size: xyz(size, height, size),
    BlockStatePalette: list(palette.map(({ id, properties }) =>
      compound({
        Name: string(`minecraft:${id}`),
        ...(properties ? { Properties: compound(Object.fromEntries(Object.entries(properties).map(([k, v]) => [k, string(v)]))) } : {}),
      })
    )),
    BlockStates: { type: "longArray", value: longs },
    TileEntities: list([]),
    Entities: list([]),
    PendingBlockTicks: list([]),
    PendingFluidTicks: list([]),
  });
};

export interface LitematicOptions {
  readonly blocks: ReadonlyArray<PlacedBlock>;
  /** 1 辺のマスの数 */
  readonly size: number;
  readonly name: string;
  readonly description: string;
  /** 作った時刻 (ミリ秒) */
  readonly now: number;
}

/** 床と床の絵 (FLOOR) と、空中のブロック (ART) を、別々に表示できるように 2 つの領域に分ける */
export const REGION_NAMES = { floor: "1_floor", art: "2_falling_art" } as const;

/** 縮める前の設計図。原点は、床の北西の角 */
export const litematicNbt = ({ blocks, size, name, description, now }: LitematicOptions): Uint8Array<ArrayBuffer> => {
  const bottom = -1;
  const top = blocks.reduce((max, { y }) => Math.max(max, y), 0);
  const split = 1;
  return writeNbt(compound({
    MinecraftDataVersion: int(DATA_VERSION),
    Version: int(SCHEMATIC_VERSION),
    SubVersion: int(1),
    Metadata: compound({
      Name: string(name),
      Author: string("narumincho.com"),
      Description: string(description),
      RegionCount: int(2),
      TotalVolume: int(size * size * (top - bottom + 1)),
      TotalBlocks: int(blocks.length),
      TimeCreated: long(now),
      TimeModified: long(now),
      EnclosingSize: xyz(size, top - bottom + 1, size),
    }),
    Regions: compound({
      [REGION_NAMES.floor]: region(blocks, size, bottom, split - bottom, bottom),
      [REGION_NAMES.art]: region(blocks, size, split, top - split + 1, bottom),
    }),
  }));
};

export const gzip = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
