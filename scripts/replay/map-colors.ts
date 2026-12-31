// ゲームの地図の色

const MAP_COLORS: ReadonlyArray<number> = [
  0, 0x7fb238, 0xf7e9a3, 0xc7c7c7, 0xff0000, 0xa0a0ff, 0xa7a7a7, 0x007c00, 0xffffff, 0xa4a8b8, 0x976d4d, 0x707070, 0x4040ff, 0x8f7748, 0xfffcf5, 0xd87f33,
  0xb24cd8, 0x6699d8, 0xe5e533, 0x7fcc19, 0xf27fa5, 0x4c4c4c, 0x999999, 0x4c7f99, 0x7f3fb2, 0x334cb2, 0x664c33, 0x667f33, 0x993333, 0x191919, 0xfaee4d, 0x5cdbd5,
  0x4a80ff, 0x00d93a, 0x815631, 0x700200, 0xd1b1a1, 0x9f5224, 0x95576c, 0x706c8a, 0xba8524, 0x677535, 0xa04d4e, 0x392923, 0x876b62, 0x575c5c, 0x7a4958, 0x4c3e5c,
  0x4c3223, 0x4c522a, 0x8e3c2e, 0x251610, 0xbd3031, 0x943f61, 0x5c191d, 0x167e86, 0x3a8e8c, 0x562c3e, 0x14b485, 0x646464, 0xd8af93, 0x7fa796,
];
const MAP_SHADES: ReadonlyArray<number> = [180, 220, 255, 135];

/** 地図 (128 x 128 の色番号) を、横に columns 枚ずつ並べた RGBA の画像にする。何も描かれていないところは透明 */
export const drawMaps = (maps: ReadonlyArray<Uint8Array>, columns: number): { data: Buffer; width: number; height: number } => {
  const [width, height] = [columns * 128, Math.ceil(maps.length / columns) * 128];
  const data = Buffer.alloc(width * height * 4);
  maps.forEach((m, k) => {
    for (let i = 0; i < 16384; i++) {
      const c = MAP_COLORS[m[i]! >> 2] ?? 0;
      if (m[i]! < 4) continue;
      const o = ((Math.floor(k / columns) * 128 + (i >> 7)) * width + (k % columns) * 128 + (i & 127)) * 4;
      const s = MAP_SHADES[m[i]! & 3]!;
      data[o] = (((c >> 16) & 255) * s) / 255;
      data[o + 1] = (((c >> 8) & 255) * s) / 255;
      data[o + 2] = ((c & 255) * s) / 255;
      data[o + 3] = 255;
    }
  });
  return { data, width, height };
};
