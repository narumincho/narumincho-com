// Minecraft の通信と Flashback の録画に出てくる値を読む
import fs from "node:fs";
import zlib from "node:zlib";
import { zipTime } from "./when.ts";

/** NBT の文字列 (Java の Modified UTF-8)。絵文字は、サロゲートの前後を 3 バイトずつに分けて書かれている */
const modifiedUtf8 = (bytes: Buffer): string => {
  if (!bytes.includes(0xed) && !bytes.includes(0xc0)) return bytes.toString("utf8");
  let s = "";
  for (let i = 0; i < bytes.length; ) {
    const a = bytes[i++]!;
    if (a < 0x80) s += String.fromCharCode(a);
    else if (a < 0xe0) s += String.fromCharCode(((a & 0x1f) << 6) | (bytes[i++]! & 0x3f));
    else s += String.fromCharCode(((a & 0x0f) << 12) | ((bytes[i++]! & 0x3f) << 6) | (bytes[i++]! & 0x3f));
  }
  return s;
};

export class Reader {
  readonly b: Buffer;
  /** 次に読む位置 */
  o: number;

  constructor(buffer: Buffer, offset = 0) {
    this.b = buffer;
    this.o = offset;
  }
  get left() {
    return this.b.length - this.o;
  }
  u8() {
    return this.b.readUInt8(this.o++);
  }
  i8() {
    return this.b.readInt8(this.o++);
  }
  bool() {
    return this.u8() !== 0;
  }
  i16() {
    const v = this.b.readInt16BE(this.o);
    this.o += 2;
    return v;
  }
  i32() {
    const v = this.b.readInt32BE(this.o);
    this.o += 4;
    return v;
  }
  i64() {
    const v = this.b.readBigInt64BE(this.o);
    this.o += 8;
    return v;
  }
  f32() {
    const v = this.b.readFloatBE(this.o);
    this.o += 4;
    return v;
  }
  f64() {
    const v = this.b.readDoubleBE(this.o);
    this.o += 8;
    return v;
  }
  varint(): number {
    let r = 0;
    for (let s = 0; s < 35; s += 7) {
      const x = this.u8();
      r |= (x & 127) << s;
      if (x < 128) return r;
    }
    throw new Error("VarInt が長すぎます");
  }
  varlong(): bigint {
    let r = 0n;
    for (let s = 0n; s < 70n; s += 7n) {
      const x = this.u8();
      r |= BigInt(x & 127) << s;
      if (x < 128) return r;
    }
    throw new Error("VarLong が長すぎます");
  }
  bytes(n: number): Buffer {
    if (n < 0 || this.o + n > this.b.length) throw new RangeError(`${n} バイト読めません`);
    const v = this.b.subarray(this.o, this.o + n);
    this.o += n;
    return v;
  }
  str() {
    return this.bytes(this.varint()).toString("utf8");
  }
  uuid() {
    return this.bytes(16).toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  }
  opt<T>(f: () => T): T | undefined {
    return this.bool() ? f() : undefined;
  }
  list<T>(f: () => T): ReadonlyArray<T> {
    const n = this.varint();
    if (n < 0 || n > this.left + 1) throw new RangeError(`リストの長さ ${n} がおかしい`);
    return Array.from({ length: n }, f);
  }
  /** ブロックの座標 (x 26 bit, z 26 bit, y 12 bit) */
  pos(): [x: number, y: number, z: number] {
    const v = this.i64();
    return [Number(v >> 38n), Number(BigInt.asIntN(12, v)), Number(BigInt.asIntN(26, v >> 12n))];
  }
  /** 名前なしの NBT (通信で使う形) */
  nbt(): any {
    const type = this.u8();
    return type === 0 ? undefined : this.#tag(type);
  }
  #name(): string {
    const n = this.b.readUInt16BE(this.o);
    this.o += 2;
    return modifiedUtf8(this.bytes(n));
  }
  #tag(type: number): any {
    switch (type) {
      case 1: return this.i8();
      case 2: return this.i16();
      case 3: return this.i32();
      case 4: return this.i64();
      case 5: return this.f32();
      case 6: return this.f64();
      case 7: return this.bytes(this.i32());
      case 8: return this.#name();
      case 9: {
        const t = this.u8();
        const n = this.i32();
        if (n > this.left + 1) throw new RangeError("NBT のリストが長すぎます");
        return Array.from({ length: Math.max(0, n) }, () => this.#tag(t));
      }
      case 10: {
        const r: Record<string, any> = {};
        for (;;) {
          const t = this.u8();
          if (t === 0) return r;
          const k = this.#name();
          r[k] = this.#tag(t);
        }
      }
      case 11: return Array.from({ length: this.i32() }, () => this.i32());
      case 12: return Array.from({ length: this.i32() }, () => this.i64());
      default: throw new Error(`NBT の型 ${type} がおかしい`);
    }
  }
}

/** zip の中のファイルを必要なものだけ展開して読む (大きなファイルがあるので、まとめて展開しない) */
export class Zip {
  readonly b: Buffer;
  readonly entries: Map<string, { method: number; size: number; at: number; saved: string }>;

  constructor(file: string) {
    this.b = fs.readFileSync(file);
    const end = this.b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (end < 0) throw new Error(`${file} は zip ではありません`);
    const count = this.b.readUInt16LE(end + 10);
    let o = this.b.readUInt32LE(end + 16);
    this.entries = new Map();
    for (let i = 0; i < count; i++) {
      const n = this.b.readUInt16LE(o + 28);
      const name = this.b.toString("utf8", o + 46, o + 46 + n);
      this.entries.set(name, {
        method: this.b.readUInt16LE(o + 10),
        size: this.b.readUInt32LE(o + 20),
        at: this.b.readUInt32LE(o + 42),
        saved: zipTime(this.b.readUInt16LE(o + 14), this.b.readUInt16LE(o + 12)),
      });
      o += 46 + n + this.b.readUInt16LE(o + 30) + this.b.readUInt16LE(o + 32);
    }
  }
  has(name: string): boolean {
    return this.entries.has(name);
  }
  names(): ReadonlyArray<string> {
    return [...this.entries.keys()];
  }
  read(name: string): Buffer {
    const e = this.entries.get(name);
    if (!e) throw new Error(`zip に ${name} がありません`);
    const from = e.at + 30 + this.b.readUInt16LE(e.at + 26) + this.b.readUInt16LE(e.at + 28);
    const raw = this.b.subarray(from, from + e.size);
    return e.method === 0 ? raw : zlib.inflateRawSync(raw);
  }
  json(name: string): any {
    return JSON.parse(this.read(name).toString("utf8"));
  }
}
