// マスごとの種類。もとの 2024→2025 のプログラムと同じ 6 種類で、マスクの画像の色もそのとき使ったもの
import { closest, type Picture, type Rgb, sideOf } from "./color.ts";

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

/** マスクで選べる、マスの役目。値は ROLES の番号。色が変わるかどうかは、2 枚の絵から決まる */
export const ROLES = ["Fallen", "Normal", "Light"] as const;
export type Role = (typeof ROLES)[number];
export type Mask = Uint8Array;

const roleIndex = (kind: CellKind): number => ROLES.findIndex((role) => kind.endsWith(role));

export const kindOf = (role: number, changes: boolean): CellKind => `${changes ? "dual" : "single"}${ROLES[role]!}`;

/** 2 枚の絵の違うところを落とすマスク。明かりは 8 マスごと */
export const autoMask = (before: Picture, after: Picture, light: boolean): Mask => {
  const size = sideOf(before);
  return before.map((color, i) => {
    if (light && (i % size) % 8 === 4 && Math.floor(i / size) % 8 === 4) return ROLES.indexOf("Light");
    return ROLES.indexOf(color === after[i] ? "Fallen" : "Normal");
  });
};

/** マスクと 2 枚の絵 → マスの種類。はじめに見える絵が、いつも 1 枚目と同じになる */
export const kindsOf = (mask: Mask, before: Picture, after: Picture): ReadonlyArray<CellKind> => Array.from(mask, (role, i) => kindOf(role, before[i] !== after[i]));

export const maskOf = (kinds: ReadonlyArray<CellKind>): Mask => Uint8Array.from(kinds, roleIndex);

/** マスクの画像 (RGBA) を読む */
export const readMask = (rgba: Uint8ClampedArray | Uint8Array): Mask => {
  const colors = CELL_KINDS.map((kind) => MASK_COLORS[kind]);
  return Uint8Array.from({ length: rgba.length / 4 }, (_, i) => roleIndex(CELL_KINDS[closest(rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!, colors)]!));
};

/** 1 マスずつの色 → RGBA */
export const paintRgba = (area: number, colorOf: (cell: number) => Rgb): Uint8ClampedArray<ArrayBuffer> => {
  const rgba = new Uint8ClampedArray(area * 4);
  for (let i = 0; i < area; i++) rgba.set([...colorOf(i), 255], i * 4);
  return rgba;
};
