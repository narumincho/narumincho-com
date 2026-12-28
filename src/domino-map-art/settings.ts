// 作り方の設定
import type { Fit } from "./image.ts";
import type { Shape } from "./plan.ts";

export interface Settings {
  readonly fit: Fit;
  readonly dither: boolean;
  readonly shape: Shape;
  readonly fewer: boolean;
  readonly light: boolean;
  /** 落ちたあとの絵ができる高さ (Y 座標) */
  readonly floorY: number;
  /** ブロックを置ける、いちばん上の高さ (Y 座標) */
  readonly topY: number;
  readonly seed: number;
}

/** オーバーワールドで置ける範囲。床のブロックを、絵の 1 段下に置く */
export const MIN_FLOOR_Y = -63;
export const MAX_TOP_Y = 319;

export const INITIAL: Settings = { fit: "cover", dither: false, shape: "tall", fewer: false, light: true, floorY: 63, topY: MAX_TOP_Y, seed: 1 };
