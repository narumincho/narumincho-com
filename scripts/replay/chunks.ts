// チャンクのパケットを読み、ブロックとバイオームの番号を取り出す
import { Reader } from "./buffer.ts";

/** 値の並び (パレット付き)。値は 64 bit の整数をまたがない */
const container = (r: Reader, pv: number, size: number, minBits: number, maxBits: number): number | Uint16Array => {
  const bits = r.u8();
  let palette: ReadonlyArray<number> | undefined;
  if (bits === 0) palette = [r.varint()];
  else if (bits <= maxBits) palette = r.list(() => r.varint());
  else if (bits > 16) throw new Error(`パレットの ${bits} bit がおかしい`);
  const width = bits === 0 ? 0 : bits <= maxBits ? Math.max(bits, minBits) : bits;
  const per = width ? Math.floor(64 / width) : 0;
  const longs = pv < 770 ? r.varint() : per ? Math.ceil(size / per) : 0;
  if (per && longs !== Math.ceil(size / per)) throw new Error("チャンクの長さが合いません");
  const data = r.bytes(longs * 8);
  if (bits === 0) return palette![0]!;
  const out = new Uint16Array(size);
  const mask = (1 << width) - 1;
  for (let i = 0; i < size; i++) {
    const long = Math.floor(i / per) * 8;
    const shift = (i % per) * width;
    let v: number;
    if (shift >= 32) v = data.readUInt32BE(long) >>> (shift - 32);
    else {
      v = data.readUInt32BE(long + 4) >>> shift;
      if (shift + width > 32) v |= data.readUInt32BE(long) << (32 - shift);
    }
    v &= mask;
    out[i] = palette ? palette[v]! : v;
  }
  return out;
};

/** 縦に 16 ブロックずつの区画。1 種類だけのときは番号 1 つ */
export interface Section {
  readonly blocks: number | Uint16Array;
  readonly biomes: number | Uint16Array;
}

export interface Chunk {
  x: number;
  z: number;
  sections: ReadonlyArray<Section>;
  entities: ReadonlyArray<{ x: number; y: number; z: number; type: number; data: any }>;
}

export function readChunk(body: Buffer, pv: number): Chunk {
  const r = new Reader(body);
  const x = r.i32();
  const z = r.i32();
  if (pv < 770) r.nbt();
  else r.list(() => (r.varint(), r.bytes(r.varint() * 8)));
  const data = r.bytes(r.varint());
  let sections: ReadonlyArray<Section> | undefined;
  // 区画の先頭は、1.21 では空でないブロックの数、新しいものでは液体の数も続く
  for (const head of [2, 4]) {
    try {
      const s = new Reader(data);
      const list: Section[] = [];
      // 後ろに余分な 0 が付いていることがあるので、区画の数は 24 (高さ -64〜319) までにする
      while (s.left > 0 && list.length < 24) {
        s.bytes(head);
        list.push({ blocks: container(s, pv, 4096, 4, 8), biomes: container(s, pv, 64, 1, 3) });
      }
      if ((list.length !== 24 && list.length !== 16) || s.b.subarray(s.o).some((v) => v !== 0)) throw new Error(`区画の数 ${list.length} がおかしい`);
      sections = list;
      break;
    } catch (error) {
      if (head === 4) throw error;
    }
  }
  const entities = r.list(() => {
    const p = r.u8();
    const y = r.i16();
    return { x: x * 16 + (p >> 4), y, z: z * 16 + (p & 15), type: r.varint(), data: r.nbt() };
  });
  return { x, z, sections: sections!, entities };
}
