// 水と溶岩の面の形。ゲームと同じ式で、まわりの高さから水面の傾きと、流れの模様の向きを決める
import type { PaletteEntry } from "./data.ts";

/** 流れる模様 (public/replay/flow.png。左が水、右が溶岩) の、1 つの幅と、まわりに伸ばした幅 */
export const FLOW_SIZE = 32;
export const FLOW_PAD = 16;

/** 源の高さ。上も同じ液体なら 1 になる */
export const SOURCE = 8 / 9;

/** まわりの高さ。同じ液体ならその高さ (上も同じ液体なら 1)、違うなら、ふさがっていれば -1、空いていれば 0 */
type HeightAt = (dx: number, dz: number) => number;

/** 水面の角の高さ。x * 2 + z の順 (北西, 南西, 北東, 南東) */
export type Corners = readonly [number, number, number, number];

const FULL: Corners = [1, 1, 1, 1];

/** 角のまわりの 4 ブロックの高さの平均。源に近い高さは 10 倍に数えるので、流れの途中だけが傾く */
const corner = (heightAt: HeightAt, own: number, dx: number, dz: number): number => {
  const [a, b] = [heightAt(dx, 0), heightAt(0, dz)];
  if (a >= 1 || b >= 1) return 1;
  let sum = 0;
  let count = 0;
  const add = (h: number) => {
    if (h < 0) return;
    const weight = h >= 0.8 ? 10 : 1;
    sum += h * weight;
    count += weight;
  };
  if (a > 0 || b > 0) {
    const c = heightAt(dx, dz);
    if (c >= 1) return 1;
    add(c);
  }
  add(own);
  add(a);
  add(b);
  return sum / count;
};

export const cornerHeights = (heightAt: HeightAt): Corners => {
  const own = heightAt(0, 0);
  if (own >= 1) return FULL;
  return [corner(heightAt, own, -1, -1), corner(heightAt, own, -1, 1), corner(heightAt, own, 1, -1), corner(heightAt, own, 1, 1)];
};

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/**
 * 流れる向き (上から見た [x, z])。流れていなければ undefined
 * @param dropTo 隣へどれだけ下がるか。隣のほうが高ければ負、流れこめなければ 0
 */
export const flowOf = (dropTo: HeightAt): readonly [x: number, z: number] | undefined => {
  let [x, z] = [0, 0];
  for (const [dx, dz] of SIDES) {
    const drop = dropTo(dx, dz);
    x += dx * drop;
    z += dz * drop;
  }
  // 高さは 1/9 きざみなので、これより小さいものは計算の誤差
  return Math.hypot(x, z) < 1e-6 ? undefined : [x, z];
};

/** 水面の角の、流れる模様の中の位置 (0〜1)。模様の下が、流れる先を向く。角の順は Corners と同じ */
export const flowUV = ([x, z]: readonly [x: number, z: number]): ReadonlyArray<readonly [u: number, v: number]> => {
  const angle = Math.atan2(z, x) - Math.PI / 2;
  const [s, c] = [Math.sin(angle) / 4, Math.cos(angle) / 4];
  return [[0.5 - c - s, 0.5 - c + s], [0.5 - c + s, 0.5 + c + s], [0.5 + c - s, 0.5 - c - s], [0.5 + c + s, 0.5 + c - s]];
};

/** 形は大きくても、水が流れこめるもの (体がぶつからないもの) */
const SOFT = /(^|_)(torch|rail|button|sapling|flower|tulip|orchid|allium|bluet|daisy|poppy|dandelion|cornflower|lily_of_the_valley|rose|peony|lilac|sunflower|grass|fern|bush|vine|vines|lichen|fire|mushroom|fungus|roots|sprouts|propagule|petals|wheat|carrots|potatoes|beetroots|crop|stem|wart|sugar_cane|seagrass|kelp|kelp_plant|coral|fan|wire|tripwire|hook|lever|ladder|portal|snow|string|scaffolding)$|^(cave_vines|weeping_vines|twisting_vines|small_dripleaf|hanging_roots)/;
/** 形は小さくても、水を止めるもの */
const HARD = /(_sign|_banner|_pressure_plate|amethyst_bud|amethyst_cluster|cobweb|bell|grindstone|lantern|chain|lightning_rod|turtle_egg|conduit|cake|bamboo|pointed_dripstone)$/;

/** 水が流れこめず、水面を引き下げないブロックか。ゲームと同じく、ぶつかる形の大きさで決まる */
export const stopsFluid = (p: PaletteEntry | null | undefined): boolean => {
  if (!p || p.k === "w") return false;
  if (p.k !== "b") return true;
  if (HARD.test(p.n)) return true;
  if (SOFT.test(p.n) || !p.q) return false;
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.q.length; i += 21) {
    for (let c = 0; c < 4; c++) {
      for (let k = 0; k < 3; k++) {
        const v = p.q[i + 1 + c * 5 + k]!;
        low[k] = Math.min(low[k]!, v);
        high[k] = Math.max(high[k]!, v);
      }
    }
  }
  const size = high.map((v, k) => v - low[k]!);
  return size[1]! >= 1 || (size[0]! + size[1]! + size[2]!) / 3 >= 0.729;
};
