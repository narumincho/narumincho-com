// 積み方 → 置くブロックの一覧
import { COLORS, type Picture } from "./color.ts";
import { hasCarpet, hasPowder, isLight } from "./cells.ts";
import { DIRECTIONS, type Plan, TRIGGER_HEIGHT } from "./plan.ts";

export interface Block {
  /** minecraft: を除いた ID */
  readonly id: string;
  readonly properties?: Readonly<Record<string, string>>;
}

export interface PlacedBlock {
  readonly x: number;
  /** 床の絵の段が 0。床は -1 */
  readonly y: number;
  readonly z: number;
  readonly block: Block;
}

const FLOOR: Block = { id: "smooth_stone" };
const LAMP: Block = { id: "verdant_froglight", properties: { axis: "y" } };
const TRIGGER: Block = { id: "stone" };
/** 松明の facing は、付いているブロックと反対の向き */
const TORCHES: ReadonlyArray<Block> = [0, 1, 2, 3].map((k) => ({ id: "wall_torch", properties: { facing: DIRECTIONS[k ^ 1]! } }));
const dyed = (type: string): ReadonlyArray<Block> => COLORS.map(({ id }) => ({ id: `${id}_${type}` }));
const WOOL = dyed("wool");
const POWDER = dyed("concrete_powder");
const CARPET = dyed("carpet");
const GLASS = dyed("stained_glass");

/** 壊すと始まるブロックのほかに、落ちるものを受け止める床も含む */
export const placedBlocks = (plan: Plan): ReadonlyArray<PlacedBlock> => {
  const { size, before, after, kinds, heights, supports, trigger } = plan;
  const blocks: PlacedBlock[] = [];
  for (const [i, kind] of kinds.entries()) {
    const [x, z] = [i % size, Math.floor(i / size)];
    const height = heights[i]!;
    const put = (y: number, block: Block) => blocks.push({ x, y, z, block });
    put(-1, isLight(kind) ? LAMP : FLOOR);
    if (isLight(kind)) put(0, GLASS[after[i]!]!);
    else if (!hasPowder(kind)) put(0, WOOL[after[i]!]!);
    if (height === 0) continue;
    put(height - 1, TORCHES[supports[i]!]!);
    if (hasPowder(kind)) put(height, POWDER[after[i]!]!);
    if (hasCarpet(kind)) put(hasPowder(kind) ? height + 1 : height, CARPET[before[i]!]!);
  }
  blocks.push({ x: trigger % size, y: TRIGGER_HEIGHT, z: Math.floor(trigger / size), block: TRIGGER });
  return blocks;
};

/** 真上から見た、落ちる前の絵と、その高さ (地図の影を出すため) */
export const topView = (plan: Plan): { picture: Picture; heights: Int16Array } => {
  const picture = new Uint8Array(plan.kinds.length);
  const heights = new Int16Array(plan.kinds.length);
  for (const [i, kind] of plan.kinds.entries()) {
    picture[i] = hasCarpet(kind) ? plan.before[i]! : plan.after[i]!;
    heights[i] = plan.heights[i]! + (kind === "dualNormal" ? 1 : 0);
  }
  return { picture, heights };
};

/** ID ごとの数 */
export const countBlocks = (blocks: ReadonlyArray<PlacedBlock>): ReadonlyMap<string, number> => {
  const counts = new Map<string, number>();
  for (const { block } of blocks) counts.set(block.id, (counts.get(block.id) ?? 0) + 1);
  return counts;
};
