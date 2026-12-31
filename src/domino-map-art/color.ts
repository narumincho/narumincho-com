// 絵の色を、Minecraft の染料 16 色に置き換える

/** 地図 1 枚の大きさ。絵の 1 ピクセルが、ブロック 1 個になる。選んだ画像は、この大きさにする */
export const SIZE = 128;
export const AREA = SIZE * SIZE;

/** 1 ピクセルを 1 つの番号 (z * 1 辺 + x) で表した、正方形の絵。値は COLORS の番号 */
export type Picture = Uint8Array;

/** 正方形に並べたマスの、1 辺のマスの数 */
export const sideOf = ({ length }: { readonly length: number }): number => Math.sqrt(length);

/** 大きさの違う絵やマスクを、ぼかさずに size x size にする */
export const resize = (cells: Uint8Array, size: number): Uint8Array => {
  const from = sideOf(cells);
  if (from === size) return cells;
  const at = (to: number) => Math.floor(((to + 0.5) * from) / size);
  return Uint8Array.from({ length: size * size }, (_, i) => cells[at(Math.floor(i / size)) * from + at(i % size)]!);
};

export type Rgb = readonly [r: number, g: number, b: number];

export interface DyeColor {
  /** ブロックの ID の前半。white なら white_wool や white_carpet になる */
  readonly id: string;
  /** 地図に描かれる色 (平らなところの明るさ) */
  readonly rgb: Rgb;
  readonly name: readonly [ja: string, en: string, eo: string];
}

/**
 * 地図での色は https://github.com/gd-codes/mc-pixelart-maker/blob/main/scripts/data.js から。
 * 羊毛・コンクリートパウダー・カーペット・色付きガラスは、どれも同じ色で描かれる
 */
export const COLORS: ReadonlyArray<DyeColor> = [
  { id: "white", rgb: [220, 220, 220], name: ["白色", "White", "Blanka"] },
  { id: "light_gray", rgb: [132, 132, 132], name: ["薄灰色", "Light Gray", "Helgriza"] },
  { id: "gray", rgb: [65, 65, 65], name: ["灰色", "Gray", "Griza"] },
  { id: "black", rgb: [21, 21, 21], name: ["黒色", "Black", "Nigra"] },
  { id: "brown", rgb: [88, 65, 44], name: ["茶色", "Brown", "Bruna"] },
  { id: "red", rgb: [132, 44, 44], name: ["赤色", "Red", "Ruĝa"] },
  { id: "orange", rgb: [186, 109, 44], name: ["橙色", "Orange", "Oranĝa"] },
  { id: "yellow", rgb: [197, 197, 44], name: ["黄色", "Yellow", "Flava"] },
  { id: "lime", rgb: [109, 176, 21], name: ["黄緑色", "Lime", "Helverda"] },
  { id: "green", rgb: [88, 109, 44], name: ["緑色", "Green", "Verda"] },
  { id: "cyan", rgb: [65, 109, 132], name: ["青緑色", "Cyan", "Bluverda"] },
  { id: "light_blue", rgb: [88, 132, 186], name: ["空色", "Light Blue", "Helblua"] },
  { id: "blue", rgb: [44, 65, 153], name: ["青色", "Blue", "Blua"] },
  { id: "purple", rgb: [132, 77, 176], name: ["紫色", "Purple", "Purpura"] },
  { id: "magenta", rgb: [153, 65, 186], name: ["赤紫色", "Magenta", "Fuksina"] },
  { id: "pink", rgb: [208, 109, 142], name: ["桃色", "Pink", "Rozkolora"] },
];

/** 地図の、北隣より高いところと低いところの明るさ (平らなところを 220 としたとき) */
export const HIGH_SHADE = 255 / 220;
export const LOW_SHADE = 180 / 220;

/** 赤の強さで重みを変えた、色の離れ具合 (mc-pixelart-maker の imageProcessor.js と同じ) */
const distance = (r: number, g: number, b: number, c: Rgb): number => {
  const [dr, dg, db] = [r - c[0], g - c[1], b - c[2]];
  return r + c[0] > 256 ? 2 * dr * dr + 4 * dg * dg + 3 * db * db : 3 * dr * dr + 4 * dg * dg + 2 * db * db;
};

/** いちばん近い色の番号。同じ近さなら先にあるほう */
export const closest = (r: number, g: number, b: number, colors: ReadonlyArray<Rgb>): number => {
  let best = 0;
  let min = Infinity;
  for (const [i, c] of colors.entries()) {
    const d = distance(r, g, b, c);
    if (d < min) {
      min = d;
      best = i;
    }
  }
  return best;
};

const RGBS = COLORS.map(({ rgb }) => rgb);
const clamp = (v: number): number => Math.min(255, Math.max(0, v));

/**
 * 正方形の RGBA の絵を、16 色の絵にする
 * @param dither 近い色を混ぜて並べ、中間の色に見せる (Floyd–Steinberg)
 */
export const toPicture = (rgba: Uint8ClampedArray | Uint8Array, dither: boolean): Picture => {
  const area = rgba.length / 4;
  const size = Math.sqrt(area);
  if (!Number.isInteger(size)) throw new Error("絵が正方形ではありません");
  const picture = new Uint8Array(area);
  /** 隣に渡した色のずれ */
  const error = new Float32Array(area * 3);
  for (let i = 0; i < area; i++) {
    // 透けているところは、白い紙の上に置いたことにする
    const alpha = rgba[i * 4 + 3]! / 255;
    const rgb = [0, 1, 2].map((k) => clamp(rgba[i * 4 + k]! * alpha + 255 * (1 - alpha) + error[i * 3 + k]!));
    const color = closest(rgb[0]!, rgb[1]!, rgb[2]!, RGBS);
    picture[i] = color;
    if (!dither) continue;
    const x = i % size;
    for (const [dx, dz, weight] of [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]] as const) {
      const to = i + dz * size + dx;
      if (x + dx < 0 || x + dx >= size || to >= area) continue;
      for (let k = 0; k < 3; k++) error[to * 3 + k]! += (rgb[k]! - RGBS[color]![k]!) * weight;
    }
  }
  return picture;
};
