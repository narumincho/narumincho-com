// マスごとの種類。もとの 2024→2025 のプログラムと同じ 6 種類で、マスクの画像の色もそのとき使ったもの
import { AREA, closest, type Picture, type Rgb, SIZE } from "./color.ts";

/**
 * single はどちらの絵でも同じ色のマス、dual は色が変わるマス。
 * Fallen は 2 枚目の色をはじめから床に置いておくマス、Normal はコンクリートパウダーが落ちてくるマス、Light は床に明かりを埋めるマス
 */
export const CELL_KINDS = ["singleFallen", "singleNormal", "singleLight", "dualFallen", "dualNormal", "dualLight"] as const;

export type CellKind = (typeof CELL_KINDS)[number];

/** コンクリートパウダーがあるマス。隣のマスの松明は、ここにだけ付けられる */
export const hasPowder = (kind: CellKind): boolean => kind === "singleNormal" || kind === "dualNormal";
/** 1 枚目の絵のカーペットがあるマス */
export const hasCarpet = (kind: CellKind): boolean => kind === "dualFallen" || kind === "dualNormal" || kind === "dualLight";
export const isLight = (kind: CellKind): boolean => kind === "singleLight" || kind === "dualLight";

/** マスクの画像の色 */
export const MASK_COLORS: Readonly<Record<CellKind, Rgb>> = {
  singleFallen: [186, 109, 44],
  singleNormal: [132, 44, 44],
  singleLight: [197, 197, 44],
  dualFallen: [88, 109, 44],
  dualNormal: [21, 21, 21],
  dualLight: [65, 65, 65],
};

/** 2 枚の絵の違うところから、マスの種類を決める。明かりは 8 マスごと */
export const autoKinds = (before: Picture, after: Picture, light: boolean): CellKind[] =>
  Array.from({ length: AREA }, (_, i) => {
    const lit = light && (i % SIZE) % 8 === 4 && Math.floor(i / SIZE) % 8 === 4;
    if (before[i] === after[i]) return lit ? "singleLight" : "singleFallen";
    return lit ? "dualLight" : "dualNormal";
  });

/** マスクの画像 (SIZE x SIZE の RGBA) → マスの種類 */
export const kindsFromMask = (rgba: Uint8ClampedArray | Uint8Array): CellKind[] => {
  const colors = CELL_KINDS.map((kind) => MASK_COLORS[kind]);
  return Array.from({ length: AREA }, (_, i) => CELL_KINDS[closest(rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!, colors)]!);
};

export const maskFromKinds = (kinds: readonly CellKind[]): Uint8ClampedArray<ArrayBuffer> => {
  const rgba = new Uint8ClampedArray(AREA * 4);
  for (const [i, kind] of kinds.entries()) rgba.set([...MASK_COLORS[kind], 255], i * 4);
  return rgba;
};
