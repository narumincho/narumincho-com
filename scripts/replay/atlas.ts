// テクスチャを 1 枚の画像にまとめる。16x16 のタイルを並べ、にじまないように縁を 4px 広げておく
import sharp from "sharp";

export const CELL = 24;
export const PAD = 4;
export const PER = 40;

/** 画像。data は RGBA */
export interface Img {
  data: Buffer;
  w: number;
  h: number;
}

/** タイルに収まらない画像と、置いた場所 */
export interface Sheet {
  key: string;
  img: Img;
  x: number;
  y: number;
}

/** テクスチャの場所。tile はタイルの番号 */
export type At = { tile: number; sheet?: undefined } | { sheet: Sheet; tile?: undefined };

export const decode = async (png: Buffer): Promise<Img> => {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};

export class Atlas {
  readonly keys = new Map<string, number>();
  /** 16x16 RGBA */
  readonly tiles: Buffer[] = [];
  readonly sheets: Sheet[] = [];
  /** まとめた画像の大きさ。layout() が決める */
  w = 0;
  h = 0;

  /** @param rgba 16x16 */
  tile(rgba: Buffer): number {
    const key = rgba.toString("latin1");
    let i = this.keys.get(key);
    if (i === undefined) {
      i = this.tiles.length;
      this.tiles.push(rgba);
      this.keys.set(key, i);
    }
    return i;
  }
  sheet(key: string, img: Img): Sheet {
    let s = this.sheets.find((e) => e.key === key);
    if (!s) this.sheets.push((s = { key, img, x: 0, y: 0 }));
    return s;
  }
  /** 並べる場所を決める。このあとで uv() が使える */
  layout() {
    this.w = PER * CELL;
    let x = 0;
    let y = Math.ceil(this.tiles.length / PER) * CELL;
    let row = 0;
    for (const s of [...this.sheets].sort((a, b) => b.img.h - a.img.h)) {
      if (x + s.img.w > this.w) {
        x = 0;
        y += row;
        row = 0;
      }
      s.x = x;
      s.y = y;
      x += s.img.w;
      row = Math.max(row, s.img.h);
    }
    this.h = Math.max(CELL, y + row);
  }
  /** 場所は { tile } か { sheet }、u と v は画像の左上からのピクセル。返す値も、まとめた画像の左上からのピクセル */
  uv(at: At, u: number, v: number): [x: number, y: number] {
    const [x, y] = at.sheet
      ? [at.sheet.x + u, at.sheet.y + v]
      : [(at.tile % PER) * CELL + PAD + u, Math.floor(at.tile / PER) * CELL + PAD + v];
    return [x, y];
  }
  async png(): Promise<Buffer> {
    const out = Buffer.alloc(this.w * this.h * 4);
    this.tiles.forEach((t, i) => {
      const cx = (i % PER) * CELL;
      const cy = Math.floor(i / PER) * CELL;
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const sx = Math.max(0, Math.min(15, x - PAD));
          const sy = Math.max(0, Math.min(15, y - PAD));
          t.copy(out, ((cy + y) * this.w + cx + x) * 4, (sy * 16 + sx) * 4, (sy * 16 + sx) * 4 + 4);
        }
      }
    });
    for (const s of this.sheets) {
      for (let y = 0; y < s.img.h; y++) {
        s.img.data.copy(out, ((s.y + y) * this.w + s.x) * 4, y * s.img.w * 4, (y + 1) * s.img.w * 4);
      }
    }
    return sharp(out, { raw: { width: this.w, height: this.h, channels: 4 } }).png({ compressionLevel: 9, effort: 10 }).toBuffer();
  }
}
