import assert from "node:assert/strict";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { placedBlocks } from "./blocks.ts";
import { autoMask, kindsOf } from "./cells.ts";
import { SIZE } from "./color.ts";
import { gzip, litematicNbt } from "./litematic.ts";
import { makePlan } from "./plan.ts";

/** 書き出すコードとは別に、NBT の決まりどおりに読む */
const readNbt = (bytes: Uint8Array): Record<string, any> => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const take = (size: number) => (at += size) - size;
  const text = () => {
    const length = view.getUint16(take(2));
    return new TextDecoder().decode(bytes.subarray(take(length), at));
  };
  const payload = (type: number): any => {
    switch (type) {
      case 3:
        return view.getInt32(take(4));
      case 4:
        return view.getBigInt64(take(8));
      case 8:
        return text();
      case 9: {
        const child = view.getUint8(take(1));
        return Array.from({ length: view.getInt32(take(4)) }, () => payload(child));
      }
      case 10: {
        const result: Record<string, any> = {};
        for (let child = view.getUint8(take(1)); child !== 0; child = view.getUint8(take(1))) {
          const name = text();
          result[name] = payload(child);
        }
        return result;
      }
      case 12:
        return Array.from({ length: view.getInt32(take(4)) }, () => view.getBigUint64(take(8)));
      default:
        throw new Error(`知らない種類 ${type}`);
    }
  };
  const root = view.getUint8(take(1));
  assert.equal(text(), "");
  const result = payload(root);
  assert.equal(at, bytes.length, "余りがあります");
  return result;
};

for (const size of [SIZE, 7]) {
  test(`${size}×${size} の設計図を読み直すと、置くブロックと同じになる`, async () => {
    const before = new Uint8Array(size * size).fill(0);
    const after = Uint8Array.from({ length: size * size }, (_, i) => (i * 7 + Math.floor(i / size)) % 16);
    const blocks = placedBlocks(makePlan({ before, after, kinds: kindsOf(autoMask(before, after, true), before, after), room: 200, shape: "tall", fewer: true, seed: 3 }));
    const nbt = readNbt(gunzipSync(await gzip(litematicNbt({ blocks, size, name: "ドミノ倒し", description: "テスト", now: 1735657200000 }))));

    assert.equal(nbt["Version"], 6);
    assert.equal(nbt["MinecraftDataVersion"], 3700);
    assert.equal(nbt["Metadata"].Name, "ドミノ倒し");
    assert.equal(nbt["Metadata"].TimeCreated, 1735657200000n);
    assert.equal(nbt["Metadata"].EnclosingSize.x, size);
    assert.equal(nbt["Metadata"].TotalBlocks, blocks.length);
    assert.equal(nbt["Metadata"].RegionCount, Object.keys(nbt["Regions"]).length);

    const read = new Map<string, string>();
    for (const { Position, Size, BlockStatePalette, BlockStates } of Object.values<any>(nbt["Regions"])) {
      assert.equal(BlockStatePalette[0].Name, "minecraft:air");
      // LitematicaBitArray.getAt と同じ読み方
      const bits = Math.max(2, 32 - Math.clz32(BlockStatePalette.length - 1));
      const volume = Size.x * Size.y * Size.z;
      assert.equal(BlockStates.length, Math.ceil((volume * bits) / 64));
      const mask = (1n << BigInt(bits)) - 1n;
      for (let i = 0; i < volume; i++) {
        const first = Math.floor((i * bits) / 64);
        const last = Math.floor(((i + 1) * bits - 1) / 64);
        const shift = BigInt((i * bits) % 64);
        let value = BlockStates[first] >> shift;
        if (last !== first) value |= BlockStates[last] << (64n - shift);
        const state = BlockStatePalette[Number(value & mask)];
        if (state.Name === "minecraft:air") continue;
        const x = Position.x + (i % Size.x);
        const z = Position.z + (Math.floor(i / Size.x) % Size.z);
        const y = Position.y + Math.floor(i / (Size.x * Size.z));
        read.set(`${x},${y},${z}`, JSON.stringify([state.Name, state.Properties ?? {}]));
      }
      assert.ok(Position.y + Size.y <= nbt["Metadata"].EnclosingSize.y);
    }
    const wanted: ReadonlyMap<string, string> = new Map(blocks.map(({ x, y, z, block }) => [`${x},${y + 1},${z}`, JSON.stringify([`minecraft:${block.id}`, block.properties ?? {}])]));
    assert.equal(read.size, blocks.length);
    assert.deepEqual(read, wanted);
  });
}
