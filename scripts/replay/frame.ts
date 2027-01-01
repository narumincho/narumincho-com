// 額縁の、裏の板と中の絵の面
import type { Vec } from "./blocks.ts";

/** 面 1 つ。[明るさ, 地図かタイルの番号, [x, y, z, テクスチャの中の位置 s, t] x 4, テクスチャの使う範囲] */
export type Flat = [shade: number, tile: number, pts: ReadonlyArray<ReadonlyArray<number>>, range?: [from: number, to: number]];

/** 額縁の向き (下・上・北・南・西・東) */
export const FACING: ReadonlyArray<Vec> = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];

/** block は、残す範囲の角から見た、額縁のあるブロック */
export const frameFace = (block: Vec, n: Vec) => {
  // 額縁の面の、右と上
  const right = n[1] ? [1, 0, 0] : [n[2], 0, -n[0]];
  const up = n[1] ? [0, 0, -n[1]] : [0, 1, 0];
  const center = (depth: number) => block.map((v, i) => v + 0.5 - n[i]! * (0.5 - depth));
  return {
    shade: n[1] > 0 ? 1 : n[1] < 0 ? 0.5 : n[2] ? 0.8 : 0.6,
    /** half: 大きさの半分, depth: 壁からの距離, turns: 45 度ずつ回した数 */
    quad: (half: number, depth: number, turns: number) => {
      const c = center(depth);
      const a = (-turns * Math.PI) / 4;
      return ([[-1, 1, 0, 0], [-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0]] as const).map(([r, w, s, t]) => {
        const [R, W] = [r * Math.cos(a) - w * Math.sin(a), r * Math.sin(a) + w * Math.cos(a)];
        return [...c.map((v, i) => Math.round((v + (right[i]! * R + up[i]! * W) * half) * 1000) / 1000), s, t];
      });
    },
  };
};

/** 面を、ビューアーが読む数の並びにする。uv は、面の中の位置 → まとめた画像の中の位置 */
export const flatten = (quads: ReadonlyArray<Flat>, uv: (tile: number, s: number, t: number, range: [from: number, to: number]) => ReadonlyArray<number>): ReadonlyArray<number> =>
  quads.flatMap(([shade, tile, pts, range]) => [shade, ...pts.flatMap(([x, y, z, s, t]) => [x!, y!, z!, ...uv(tile, s!, t!, range!).map((v) => Math.round(v * 100) / 100)])]);
