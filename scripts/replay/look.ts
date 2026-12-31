// アイテムの見た目 (絵か形) と、手に持ったときの置き方を、Minecraft のアイテムの定義から決める
import { map3 } from "../../src/lib/tuple.ts";
import { type At, type Atlas, decode, type Img } from "./atlas.ts";
import type { Blocks, Display, Face, Quad, Vec } from "./blocks.ts";
import type { Minecraft } from "./minecraft.ts";

/** アイテムの、見た目を決めるところ。potion は色か、ポーションの名前 */
export interface Piece {
  id: string;
  dye?: number | undefined;
  potion?: number | string | undefined;
}

/** 描くもの 1 つ。model (モデルの名前) か special (形がゲームの中にあるもの。置き方は base のモデル) のどちらかがある */
interface Part {
  model?: string;
  tints?: ReadonlyArray<any>;
  special?: string;
  base?: string;
  move?: Vec | undefined;
}

/** 絵なら at と m (行ごとの、透けていないところのビット)、形なら quads。hold は手に持ったときの置き方 [右手, 左手] */
export interface ItemLook {
  hold?: ReadonlyArray<ReadonlyArray<number>>;
  at?: At;
  m?: ReadonlyArray<number>;
  quads?: ReadonlyArray<Quad>;
}

const strip = (s: string) => s.replace(/^minecraft:/, "");
const HAND = "thirdperson_righthand";
/** 手に持ったときだけ立体になるもの (1.21.3 まで。そのあとは定義に書いてある) */
const IN_HAND: Record<string, string> = { trident: "item/trident_in_hand", spyglass: "item/spyglass_in_hand" };
/** 使っているあいだの見た目を選ぶ条件 (1.21.3 まで) */
const USING: ReadonlyArray<string> = ["blocking", "throwing", "tooting", "pulling"];

const WATER = 0x385dc6;
/** ポーションの色 (名前から long_ と strong_ を除いたもの) */
const POTIONS: Record<string, number> = {
  night_vision: 0xc2ff66, invisibility: 0xf6f6f6, leaping: 0xfdff84, fire_resistance: 0xff9900, swiftness: 0x33ebff, slowness: 0x8bafe0,
  turtle_master: 0x8d82e6, water_breathing: 0x98dac0, healing: 0xf82423, harming: 0xa9656a, poison: 0x87a363, regeneration: 0xcd5cab,
  strength: 0xffc700, weakness: 0x484d48, luck: 0x59c106, slow_falling: 0xf3cfb9, wind_charged: 0xbdc9ff, weaving: 0x78695a, oozing: 0x99ffa3, infested: 0x8c9b8c,
};
const LEATHER = 0xa06540;
const rgb = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/** 定義の木をたどって、描くものの一覧にする */
const resolve = (node: any, using: boolean): Part[] => {
  const next = (n: unknown): Part[] => (n ? resolve(n, using) : []);
  switch (strip(node?.type ?? "")) {
    case "model":
      return [{ model: node.model, tints: node.tints }];
    case "special":
      return [{ special: strip(node.model.type), base: node.base }];
    case "composite":
      return node.models.flatMap((m: any) => next(m).map((e) => ({ ...e, move: m.transformation?.translation })));
    case "condition":
      return next(strip(node.property) === "using_item" && using ? node.on_true : node.on_false);
    case "select": {
      const hand = strip(node.property) === "display_context" && node.cases.find((c: any) => [c.when].flat().includes(HAND));
      return next((hand || undefined)?.model ?? node.fallback ?? node.cases[0]?.model);
    }
    case "range_dispatch":
      return next(using ? node.entries.at(-1)?.model : (node.entries[0]?.model ?? node.fallback));
    default:
      return [];
  }
};

/** 置き方。[回転 x, y, z (度), ずれ x, y, z (ブロック), 大きさ x, y, z] */
const placement = (display: Display | undefined): ReadonlyArray<number> | undefined => {
  if (!display) return undefined;
  const { rotation = [0, 0, 0], translation = [0, 0, 0], scale = [1, 1, 1] } = display;
  return [...rotation, ...translation.map((v) => Math.max(-5, Math.min(5, v / 16))), ...scale];
};

export class Looks {
  readonly mc: Minecraft;
  readonly atlas: Atlas;
  readonly blocks: Blocks;
  /** 草・葉・水の色の番号 → 色 */
  readonly tintOf: (n: number) => number[];

  constructor(mc: Minecraft, atlas: Atlas, blocks: Blocks, tintOf: (n: number) => number[]) {
    this.mc = mc;
    this.atlas = atlas;
    this.blocks = blocks;
    this.tintOf = tintOf;
  }

  /** 描くものの一覧 */
  parts(id: string, using: boolean): ReadonlyArray<Part> {
    const { asset } = this.mc;
    const file = `items/${id}.json`;
    if (asset.has(file)) return resolve(asset.json(file).model, using);
    const model = IN_HAND[id] ?? `item/${id}`;
    if (!asset.has(`models/${model}.json`)) return [];
    const j = asset.json(`models/${model}.json`);
    const over = using && j.overrides?.filter((o: any) => USING.some((k) => o.predicate[k] !== undefined)).at(-1);
    const chosen = over?.model ?? model;
    const { elements, flat } = this.blocks.model(chosen);
    return [elements || flat ? { model: chosen } : { special: id, base: chosen }];
  }

  /** 絵の n 枚目に付ける色 */
  tint({ id, dye, potion }: Piece, tints: ReadonlyArray<any> | undefined, n: number): number[] | undefined {
    const color = typeof potion === "number" ? potion : (POTIONS[potion?.replace(/^(long|strong)_/, "")!] ?? WATER);
    if (!tints) {
      if (n !== 0) return undefined;
      if (/potion$|^tipped_arrow$/.test(id)) return rgb(color);
      return id.startsWith("leather_") ? rgb(dye ?? LEATHER) : undefined;
    }
    const t = tints[n];
    if (!t) return undefined;
    switch (strip(t.type)) {
      case "potion": return rgb(color);
      case "dye": return rgb(dye ?? t.default);
      case "grass": return this.tintOf(1);
      case "constant": return Array.isArray(t.value) ? t.value.map((v: number) => v * 255) : rgb(t.value);
      default: return typeof t.default === "number" ? rgb(t.default) : undefined;
    }
  }

  /** 絵を重ねて 1 枚にする */
  async icon(item: Piece, { model, tints }: Part): Promise<Img | undefined> {
    const { textures } = this.blocks.model(model!);
    let out: Img | undefined;
    for (let n = 0; textures[`layer${n}`] !== undefined; n++) {
      const file = `textures/${strip(textures[`layer${n}`]!)}.png`;
      if (!this.mc.asset.has(file)) continue;
      const img = await decode(this.mc.asset.read(file));
      // 動くテクスチャは最初の 1 コマ
      const w = img.w;
      out ??= { w, h: w, data: Buffer.alloc(w * w * 4) };
      if (out.w !== w) continue;
      const tint = this.tint(item, tints, n) ?? [255, 255, 255];
      for (let i = 0; i < w * w * 4; i += 4) {
        const a = img.data[i + 3]! / 255;
        const under = (out.data[i + 3]! / 255) * (1 - a);
        if (a + under === 0) continue;
        for (let k = 0; k < 3; k++) out.data[i + k] = Math.round((((img.data[i + k]! * tint[k]!) / 255) * a + out.data[i + k]! * under) / (a + under));
        out.data[i + 3] = Math.round((a + under) * 255);
      }
    }
    return out;
  }

  async look(item: Piece, using = false): Promise<ItemLook> {
    const { id } = item;
    const parts = this.parts(id, using);
    const out: ItemLook = {};
    const faces: Face[] = [];
    for (const part of parts) {
      const { display } = this.blocks.model((part.model ?? part.base)!);
      out.hold ??= [placement(display[HAND]) ?? placement({}), placement(display.thirdperson_lefthand)].filter((e) => e !== undefined);
      const move = (list: ReadonlyArray<Face>): ReadonlyArray<Face> => (part.move ? list.map((f) => ({ ...f, pts: f.pts.map((p) => map3(p, (v, i) => v + part.move![i]!)) })) : list);
      if (part.special) {
        // 顔のスキンはビューアーで貼る
        if (part.special === "player_head" || id === "player_head") continue;
        if (part.special === "bed" || id.endsWith("_bed")) {
          for (const [half, z] of [["head", 0], ["foot", 1]] as const) {
            const list = (await this.blocks.entity({ name: id, props: { facing: "north", part: half } })) ?? [];
            faces.push(...list.map((f) => ({ ...f, pts: f.pts.map(([x, y, w]): Vec => [x, y, w + z]) })));
          }
        } else faces.push(...((await this.blocks.entity({ name: id, props: { facing: id.endsWith("shulker_box") ? "up" : "south", rotation: "0" } })) ?? []));
        continue;
      }
      if (this.blocks.model(part.model!).elements) {
        const list = await this.blocks.facesOf([{ model: part.model! }]);
        const tint = this.tint(item, part.tints, 0);
        faces.push(...move(list).map((f) => (f.tint && tint ? { ...f, color: tint } : f)));
      } else if (!out.at) {
        const img = await this.icon(item, part);
        if (!img || img.w > 32) continue;
        out.at = img.w === 16 ? { tile: this.atlas.tile(img.data) } : { sheet: this.atlas.sheet(`item:${JSON.stringify(item)}:${using}`, img) };
        out.m = Array.from({ length: img.w }, (_, y) => {
          let bits = 0;
          for (let x = 0; x < img.w; x++) if (img.data[(y * img.w + x) * 4 + 3]! > 25) bits += 2 ** x;
          return bits;
        });
      }
    }
    if (faces.length) out.quads = this.blocks.quads(faces);
    return out;
  }
}
