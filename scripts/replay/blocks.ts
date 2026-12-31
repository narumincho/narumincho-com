// ブロックの状態を、ビューアーが描ける形 (立方体か、面の一覧) にする。形とテクスチャは Minecraft のモデルから作る
import { map2, map3 } from "../../src/lib/tuple.ts";
import type { PaletteEntry } from "../../src/replay/data.ts";
import { type At, type Atlas, decode, type Img, type Sheet } from "./atlas.ts";
import type { Minecraft, State } from "./minecraft.ts";

export type Vec = [x: number, y: number, z: number];
type UV = [u: number, v: number];
type Axis = "x" | "y" | "z";
type Color = number[];
type Dir = "east" | "west" | "up" | "down" | "south" | "north";

/** モデルのファイルから読んだもの。親のモデルの中身も入っている */
interface Model {
  textures: Record<string, string>;
  elements?: ReadonlyArray<Element> | undefined;
  display: Record<string, Display>;
  /** 絵 1 枚で描くアイテム */
  flat: boolean;
}
interface Element {
  from: Vec;
  to: Vec;
  faces: Record<Dir, { texture: string; uv?: [u0: number, v0: number, u1: number, v1: number]; rotation?: number; cullface?: string; tintindex?: number }>;
  rotation?: { origin: Vec; axis?: Axis; angle?: number; rescale?: boolean } & Partial<Record<Axis, number>>;
  shade?: boolean;
}
/** 手に持ったときなどの置き方 */
export interface Display {
  rotation?: Vec;
  translation?: Vec;
  scale?: Vec;
}

/** モデルと、その回し方 */
export interface Part {
  model: string;
  x?: number;
  y?: number;
  z?: number;
  uvlock?: boolean;
}

/** 形の面 1 つ */
export interface Face {
  /** 左上・左下・右下・右上 (外から見て) */
  pts: ReadonlyArray<Vec>;
  /** pts の順の、画像のピクセル (16 で 1 枚分) */
  uv: ReadonlyArray<UV>;
  img: Img;
  /** 向いている方 (NORMALS の番号) */
  side: number;
  /** 隣がふさがっていたら省ける向き。無ければ -1 */
  cull: number;
  shade: boolean;
  texture?: string;
  /** 軸にそった面か */
  straight?: boolean;
  /** 草や葉の色を付けるか */
  tint?: boolean;
  /** 厚みのない部品か */
  flat?: boolean;
  /** タイルに収まらない画像のとき */
  sheet?: Sheet;
  color?: Color | undefined;
  /** 半透明のところがあるか */
  alpha?: boolean;
}

/** テクスチャの置き場所と色の決まった面 */
export interface Quad {
  f: Face;
  at: At;
  tint: number | Color | undefined;
}

/** ビューアーのパレットの 1 つ。面の一覧 (quads) は、finish で数の並び (q) にする */
export type Entry = Omit<PaletteEntry, "q" | "qc" | "qt" | "tm"> & {
  quads?: ReadonlyArray<Quad>;
  /** 水だけは、面ごとに分けずに 1 つの数 */
  tm?: ReadonlyArray<number> | number;
};

/** 頭のスキンのように、Minecraft の中に無い画像を使うブロックは、skin に入れる */
export type Look = State & { skin?: { key: string; img: Img } | undefined };

/** 面の番号はビューアーの FACES と同じ順: +x, -x, +y, -y, +z, -z */
const DIRS: ReadonlyArray<string> = ["east", "west", "up", "down", "south", "north"];
const NORMALS: ReadonlyArray<Vec> = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** 立方体の面の角と、ビューアーの faceUV と同じ向きのテクスチャの座標 (左上が 0,0) */
const faceUV = (f: number, [x, y, z]: Vec): UV => {
  switch (f) {
    case 0: return [1 - z, 1 - y];
    case 1: return [z, 1 - y];
    case 2: return [x, z];
    case 3: return [x, 1 - z];
    case 4: return [x, 1 - y];
    default: return [1 - x, 1 - y];
  }
};

const DYES: Record<string, number> = {
  white: 0xf9fffe, orange: 0xf9801d, magenta: 0xc74ebd, light_blue: 0x3ab3da, yellow: 0xfed83d, lime: 0x80c71f, pink: 0xf38baa, gray: 0x474f52,
  light_gray: 0x9d9d97, cyan: 0x169c9c, purple: 0x8932b8, blue: 0x3c44aa, brown: 0x835432, green: 0x5e7c16, red: 0xb02e26, black: 0x1d1d21,
};
const rgb = (n: number): Color => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/** モデルが絵だけのブロックの、テクスチャの名前 */
const CHESTS: Readonly<Record<string, string>> = { chest: "normal", trapped_chest: "trapped", ender_chest: "ender" };
const HEADS: Readonly<Record<string, string>> = {
  skeleton: "entity/skeleton/skeleton", wither_skeleton: "entity/skeleton/wither_skeleton",
  zombie: "entity/zombie/zombie", creeper: "entity/creeper/creeper", piglin: "entity/piglin/piglin", dragon: "entity/enderdragon/dragon",
};

const INVISIBLE: ReadonlySet<string> = new Set(["air", "cave_air", "void_air", "barrier", "light", "structure_void", "moving_piston"]);
const GRASS: ReadonlySet<string> = new Set(["grass_block", "short_grass", "tall_grass", "fern", "large_fern", "potted_fern", "sugar_cane", "bush", "pink_petals", "wildflowers"]);
const FOLIAGE: ReadonlySet<string> = new Set(["oak_leaves", "jungle_leaves", "acacia_leaves", "dark_oak_leaves", "mangrove_leaves", "vine"]);

/** 光る強さ (ブロックの番号の表には入っていないので、主なものを書く) */
const lightOf = (name: string, p: State["props"]): number => {
  if (p.lit === "false") return 0;
  if (name.endsWith("candle") || name.endsWith("candle_cake")) return p.lit === "true" ? 3 * Number(p.candles ?? 1) : 0;
  if (/^(waxed_)?(exposed_|weathered_|oxidized_)?copper_bulb$/.test(name)) return name.includes("oxidized") ? 4 : name.includes("weathered") ? 8 : name.includes("exposed") ? 12 : 15;
  if (/copper_lantern$/.test(name)) return 15;
  if (/copper_(wall_)?torch$/.test(name)) return 14;
  switch (name) {
    case "lava": case "glowstone": case "sea_lantern": case "shroomlight": case "jack_o_lantern": case "lantern": case "beacon": case "conduit":
    case "campfire": case "redstone_lamp": case "ochre_froglight": case "verdant_froglight": case "pearlescent_froglight": case "fire":
    case "end_portal": case "lava_cauldron":
      return 15;
    case "torch": case "wall_torch": case "end_rod": case "cave_vines": case "cave_vines_plant":
      return name.startsWith("cave") && p.berries !== "true" ? 0 : 14;
    case "blast_furnace": case "furnace": case "smoker": return 13;
    case "nether_portal": return 11;
    case "soul_torch": case "soul_wall_torch": case "soul_lantern": case "soul_campfire": case "soul_fire": case "crying_obsidian": return 10;
    case "redstone_ore": case "deepslate_redstone_ore": return 9;
    case "redstone_torch": case "redstone_wall_torch": case "ender_chest": case "enchanting_table": return 7;
    case "glow_lichen": return 7;
    case "sea_pickle": return p.waterlogged === "true" ? 3 + 3 * Number(p.pickles) : 0;
    case "amethyst_cluster": return 5;
    case "magma_block": return 3;
    case "respawn_anchor": return Math.floor((Number(p.charges) / 4) * 15);
    default: return 0;
  }
};

const redstone = (power: number): Color => {
  const f = power / 15;
  const r = f * 0.6 + (f > 0 ? 0.4 : 0.3);
  return [r, f * f * 0.7 - 0.5, f * f * 0.6 - 0.7].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255));
};
/** 色を付ける面の色: 1 草 2 葉 3 水 (バイオームで変わる)、または決まった色 */
const tintOf = (name: string, p: State["props"]): number | Color | undefined => {
  if (GRASS.has(name)) return 1;
  if (FOLIAGE.has(name)) return 2;
  if (name.includes("cauldron")) return 3;
  if (name === "spruce_leaves") return rgb(0x619961);
  if (name === "birch_leaves") return rgb(0x80a755);
  if (name === "lily_pad") return rgb(0x208030);
  if (name === "leaf_litter") return rgb(0x9a6b46);
  if (name === "redstone_wire") return redstone(Number(p.power));
  if (name.startsWith("attached_")) return [224, 199, 28];
  if (name.endsWith("_stem") && p.age) return [Number(p.age) * 32, 255 - Number(p.age) * 8, Number(p.age) * 4];
  return undefined;
};

const strip = (s: string) => s.replace(/^minecraft:/, "");
const rotate = (v: Vec, axis: Axis, degree: number, o: Vec = [0.5, 0.5, 0.5]): Vec => {
  const a = (degree * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const [x, y, z] = [v[0] - o[0], v[1] - o[1], v[2] - o[2]];
  const r: Vec = axis === "x" ? [x, y * c - z * s, y * s + z * c] : axis === "y" ? [x * c + z * s, y, z * c - x * s] : [x * c - y * s, x * s + y * c, z];
  return [r[0] + o[0], r[1] + o[1], r[2] + o[2]];
};
const cross = (a: Vec, b: Vec, c: Vec): Vec => {
  const u: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: Vec = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
};
const nearest = (n: Vec): number => {
  let best = 0;
  let dot = -Infinity;
  NORMALS.forEach((m, i) => {
    const d = m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
    if (d > dot + 1e-6) [best, dot] = [i, d];
  });
  return best;
};

export class Blocks {
  readonly mc: Minecraft;
  readonly atlas: Atlas;
  readonly images = new Map<string, Img | undefined>();
  readonly models = new Map<string, Model>();
  readonly stateFiles = new Map<string, any>();
  readonly missing = new Set<string>();

  constructor(mc: Minecraft, atlas: Atlas) {
    this.mc = mc;
    this.atlas = atlas;
  }

  async image(name: string): Promise<Img | undefined> {
    const key = strip(name);
    if (!this.images.has(key)) {
      const file = `textures/${key}.png`;
      this.images.set(key, this.mc.asset.has(file) ? await decode(this.mc.asset.read(file)) : undefined);
      if (!this.images.get(key)) this.missing.add(`texture ${key}`);
    }
    return this.images.get(key);
  }

  model(name: string): Model {
    const key = strip(name);
    let m = this.models.get(key);
    if (m) return m;
    m = { textures: {}, elements: undefined, display: {}, flat: false };
    const file = `models/${key}.json`;
    if (this.mc.asset.has(file)) {
      const j = this.mc.asset.json(file);
      const builtin = j.parent?.match(/^(?:minecraft:)?builtin\/(.+)$/)?.[1];
      const parent: Model = j.parent && !builtin ? this.model(j.parent) : { textures: {}, display: {}, flat: builtin === "generated" };
      const textures = Object.fromEntries(
        Object.entries<string | { sprite?: string }>(j.textures ?? {}).map(([k, v]) => [k, typeof v === "string" ? v : (v.sprite ?? "missing")]),
      );
      m = { textures: { ...parent.textures, ...textures }, elements: j.elements ?? parent.elements, display: { ...parent.display, ...j.display }, flat: parent.flat };
    }
    this.models.set(key, m);
    return m;
  }

  /** 状態に合うモデルと回し方 */
  parts({ name, props }: State): ReadonlyArray<Part> {
    if (!this.stateFiles.has(name)) {
      const file = `blockstates/${name}.json`;
      this.stateFiles.set(name, this.mc.asset.has(file) ? this.mc.asset.json(file) : { variants: {} });
    }
    const j = this.stateFiles.get(name);
    const first = (v: Part | Part[]): Part => (Array.isArray(v) ? v[0]! : v);
    if (j.variants) {
      for (const [k, v] of Object.entries<Part | Part[]>(j.variants)) {
        if (k === "" || k.split(",").every((c) => props[c.split("=")[0]!] === c.split("=")[1])) return [first(v)];
      }
      return [];
    }
    const match = (w: any): boolean => {
      if (w.OR) return w.OR.some(match);
      if (w.AND) return w.AND.every(match);
      return Object.entries(w).every(([k, v]) => String(v).split("|").includes(props[k]!));
    };
    const multipart: ReadonlyArray<{ when?: unknown; apply: Part | Part[] }> = j.multipart;
    return multipart.filter((m) => !m.when || match(m.when)).map((m) => first(m.apply));
  }

  /** ブロックの面の一覧 */
  faces(state: State): Promise<ReadonlyArray<Face>> {
    return this.facesOf(this.parts(state));
  }

  /** モデルの面の一覧。uv は画像のピクセル (16 で 1 枚分) */
  async facesOf(parts: ReadonlyArray<Part>): Promise<ReadonlyArray<Face>> {
    const out: Face[] = [];
    for (const part of parts) {
      const model = this.model(part.model);
      const resolve = (t: string): string | undefined => {
        let v: string | undefined = t;
        for (let i = 0; i < 10 && v !== undefined && (v.startsWith("#") || v in model.textures); i++) v = model.textures[v.replace("#", "")];
        return v?.startsWith("#") ? undefined : v;
      };
      for (const e of model.elements ?? []) {
        const [a, b] = map2([e.from, e.to], (corner) => map3(corner, (v) => v / 16));
        const flat = a.some((v, i) => v === b[i]);
        for (const [dir, face] of Object.entries(e.faces)) {
          const f = DIRS.indexOf(dir);
          const texture = resolve(face.texture);
          const img = texture && (await this.image(texture));
          if (!img) continue;
          // 左上・左下・右下・右上 (外から見て)
          const corners: Readonly<Record<string, [Vec, Vec, Vec, Vec]>> = {
            east: [[b[0], b[1], b[2]], [b[0], a[1], b[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]]],
            west: [[a[0], b[1], a[2]], [a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]]],
            up: [[a[0], b[1], a[2]], [a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[1], a[2]]],
            down: [[a[0], a[1], b[2]], [a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]]],
            south: [[a[0], b[1], b[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]]],
            north: [[b[0], b[1], a[2]], [b[0], a[1], a[2]], [a[0], a[1], a[2]], [a[0], b[1], a[2]]],
          };
          const c = corners[dir]!;
          const auto = (): [number, number, number, number] => {
            const [p, q] = [faceUV(f, c[0]), faceUV(f, c[2])];
            return [p[0] * 16, p[1] * 16, q[0] * 16, q[1] * 16];
          };
          const [u0, v0, u1, v1] = face.uv ?? auto();
          let uv: ReadonlyArray<UV> = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
          const turn = (face.rotation ?? 0) / 90;
          uv = uv.map((_, i) => uv[(i + turn) % 4]!);
          let pts: ReadonlyArray<Vec> = c;
          if (e.rotation) {
            const o = map3(e.rotation.origin, (v) => v / 16);
            const turns: ReadonlyArray<[axis: Axis, angle: number]> = e.rotation.axis
              ? [[e.rotation.axis, e.rotation.angle!]]
              : (["x", "y", "z"] as const).flatMap((k): ReadonlyArray<[Axis, number]> => (e.rotation![k] ? [[k, e.rotation![k]]] : []));
            for (const [axis, angle] of turns) {
              pts = pts.map((p) => rotate(p, axis, angle, o));
              if (e.rotation.rescale) {
                const s = 1 / Math.cos((angle * Math.PI) / 180);
                pts = pts.map((p) => map3(p, (v, i) => ("xyz"[i] === axis ? v : (v - o[i]!) * s + o[i]!)));
              }
            }
          }
          const turnBlock = (p: Vec): Vec => {
            let r = p;
            if (part.x) r = rotate(r, "x", -part.x);
            if (part.y) r = rotate(r, "y", -part.y);
            if (part.z) r = rotate(r, "z", -part.z);
            return r;
          };
          pts = pts.map(turnBlock).map((p) => map3(p, (v) => Math.round(v * 1e5) / 1e5));
          const normal = cross(pts[0]!, pts[1]!, pts[2]!);
          const side = nearest(normal);
          const straight = Math.abs(Math.hypot(...normal) - Math.abs(normal[side >> 1]!)) < 1e-4;
          if (part.uvlock && straight) {
            // 回しても模様の向きを変えない
            uv = pts.map((p) => map2(faceUV(side, p), (v) => v * 16));
          }
          let cull = -1;
          if (face.cullface) {
            const normal = NORMALS[DIRS.indexOf(face.cullface === "bottom" ? "down" : face.cullface)]!;
            cull = nearest(map3(turnBlock(map3(normal, (v) => v + 0.5)), (v) => v - 0.5));
          }
          out.push({ pts, uv, texture: strip(texture), img, side, straight, cull, tint: face.tintindex !== undefined, shade: e.shade !== false && straight, flat });
        }
      }
    }
    return out;
  }

  /** 画像の一部 (動くテクスチャは最初の 1 コマ) を 16x16 のタイルにする */
  baked(face: Face, side: number): Buffer {
    const { img } = face;
    const out = Buffer.alloc(1024);
    // 面の角のテクスチャ座標から、面の中の位置 → 画像の位置 を求める
    const corners = face.pts.map((p) => faceUV(side, p));
    const at = (u: number, v: number): UV => {
      let s = 0;
      let x = 0;
      let y = 0;
      corners.forEach(([cu, cv], i) => {
        const w = (cu > 0.5 ? u : 1 - u) * (cv > 0.5 ? v : 1 - v);
        s += w;
        x += face.uv[i]![0] * w;
        y += face.uv[i]![1] * w;
      });
      return [x / s, y / s];
    };
    const scale = img.w / 16;
    for (let j = 0; j < 16; j++) {
      for (let i = 0; i < 16; i++) {
        const [x, y] = at((i + 0.5) / 16, (j + 0.5) / 16);
        const px = Math.max(0, Math.min(img.w - 1, Math.floor(x * scale)));
        const py = Math.max(0, Math.min(Math.min(img.h, img.w) - 1, Math.floor(y * scale)));
        img.data.copy(out, (j * 16 + i) * 4, (py * img.w + px) * 4, (py * img.w + px) * 4 + 4);
      }
    }
    return out;
  }
  square(img: Img): Buffer {
    const out = Buffer.alloc(1024);
    const s = img.w / 16;
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) img.data.copy(out, (j * 16 + i) * 4, (Math.floor(j * s) * img.w + Math.floor(i * s)) * 4, (Math.floor(j * s) * img.w + Math.floor(i * s)) * 4 + 4);
    return out;
  }

  /** ビューアーのパレットの 1 つ。見えないものは null */
  async entry(state: Look): Promise<Entry | null> {
    const { name, props } = state;
    if (INVISIBLE.has(name)) return null;
    const lv = lightOf(name, props);
    const base = { n: name, ...(lv ? { lv } : {}) };
    if (name === "water" || name === "bubble_column" || name === "lava") {
      const lava = name === "lava";
      const t = this.atlas.tile(this.square((await this.image(lava ? "block/lava_still" : "block/water_still"))!));
      // 流れているものは、源から離れるほど低い
      const level = Number(props.level ?? 0);
      const h = Math.round(((level > 0 && level < 8 ? 8 - level : 8) / 9) * 100) / 100;
      return { k: "w", c: lava ? [207, 92, 20] : [48, 92, 200], ...(lava ? { e: 1 } : {}), ...base, h, tx: Array(6).fill(t), ...(lava ? {} : { tm: 3 }) };
    }
    const wet: Pick<Entry, "wl"> = props.waterlogged === "true" || /^(tall_)?seagrass$|^kelp(_plant)?$/.test(name) ? { wl: 1 } : {};
    const special = await this.entity(state);
    const faces = special ?? (await this.faces(state));
    if (faces.length === 0) return null;
    const tint = tintOf(name, props);
    const avg = this.average(faces[0]!);

    // 6 面とも端から端まである立方体
    const full = (f: Face) => f.straight && !f.sheet && f.pts.every((p) => p.every((v) => v === 0 || v === 1)) && f.pts.every((p) => p[f.side >> 1] === (f.side % 2 ? 0 : 1));
    if (!special && faces.every(full) && new Set(faces.map((f) => f.side)).size === 6) {
      let clear = false;
      let translucent = false;
      const tx: number[] = [];
      const tm: number[] = [];
      for (let side = 0; side < 6; side++) {
        const layers = faces.filter((f) => f.side === side);
        if (name === "grass_block" && props.snowy === "false" && side !== 2 && side !== 3) {
          tx.push(-1);
          tm.push(0);
          continue;
        }
        const bottom = this.baked(layers[0]!, side);
        for (const l of layers.slice(1)) {
          const over = this.baked(l, side);
          for (let i = 0; i < 1024; i += 4) if (over[i + 3]! > 127) over.copy(bottom, i, i, i + 4);
        }
        for (let i = 3; i < 1024; i += 4) {
          if (bottom[i]! < 10) clear = true;
          else if (bottom[i]! < 250) translucent = true;
        }
        tx.push(this.atlas.tile(bottom));
        tm.push(layers[0]!.tint && tint ? (Array.isArray(tint) ? 4 : tint) : 0);
      }
      const k = name.endsWith("_leaves") ? "l" : clear || translucent ? "t" : "f";
      return { k, c: avg, ...base, ...wet, tx, ...(tm.some(Boolean) ? { tm } : {}), ...(Array.isArray(tint) ? { tf: tint } : {}), ...(lv >= 14 && k === "f" ? { e: 1 } : {}) };
    }

    let translucent = false;
    for (const f of faces) {
      if (f.alpha === undefined) {
        f.alpha = false;
        for (let i = 3; i < f.img.data.length; i += 4) if (f.img.data[i]! > 9 && f.img.data[i]! < 250) f.alpha = true;
      }
      translucent ||= f.alpha && !f.sheet;
    }
    const quads = this.quads(faces, tint);
    return { k: "b", c: avg, ...base, ...wet, ...(translucent ? { a: 1 } : {}), ...(lv >= 14 ? { e: 1 } : {}), quads };
  }

  /** 面の一覧に、テクスチャの置き場所と色を付ける */
  quads(faces: ReadonlyArray<Face>, tint?: number | Color): ReadonlyArray<Quad> {
    return faces.map((f) => ({
      f,
      at: f.sheet ? { sheet: f.sheet } : { tile: this.atlas.tile(this.square(f.img)) },
      tint: f.color ?? (f.tint ? tint : undefined),
    }));
  }

  average(face: Face): Color {
    const { data } = face.img;
    let n = 0;
    const s: Color = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]! < 128) continue;
      n++;
      for (let k = 0; k < 3; k++) s[k]! += data[i + k]!;
    }
    return s.map((v) => Math.round(v / Math.max(1, n)));
  }

  /** 並べる場所が決まったあとで、面の一覧を数の並びにする */
  finish<E extends { quads?: ReadonlyArray<Quad> }>(entry: E | null): (Omit<E, "quads"> & Pick<PaletteEntry, "q" | "qc" | "qt">) | null {
    if (!entry?.quads) return entry;
    const { quads, ...rest } = entry;
    const q: number[] = [];
    const r = (v: number) => Math.round(v * 1e4) / 1e4;
    for (const { f, at } of quads) {
      q.push(f.shade ? f.side : 2);
      f.pts.forEach((p, i) => {
        const [u, v] = this.atlas.uv(at, f.uv[i]![0], f.uv[i]![1]);
        q.push(r(p[0]), r(p[1]), r(p[2]), r(u), r(v));
      });
    }
    const cull = quads.map(({ f }) => f.cull ?? -1);
    const tint = quads.map((e) => e.tint ?? 0);
    return { ...rest, q, ...(cull.some((c) => c >= 0) ? { qc: cull } : {}), ...(tint.some(Boolean) ? { qt: tint } : {}) };
  }

  /**
   * チェストや看板のように、モデルが絵だけで形を持たないブロック。
   * Minecraft の中の箱の置き方 (ModelPart) をそのまま使う
   */
  async entity(state: Look): Promise<ReadonlyArray<Face> | undefined> {
    const { name, props } = state;
    const out: Face[] = [];
    /** 箱 1 つ。place は箱の座標 (px) → ブロックの中の座標 */
    const box = async (texture: string | { key: string; img: Img }, [u, v]: UV, [x, y, z]: Vec, [w, h, d]: Vec, place: (q: Vec) => Vec, color?: Color) => {
      const img = typeof texture === "string" ? await this.image(texture) : texture.img;
      if (!img) return;
      const sheet = this.atlas.sheet(typeof texture === "string" ? texture : texture.key, img);
      const [X, Y, Z] = [x + w, y + h, z + d];
      const p: ReadonlyArray<Vec> = [[x, y, z], [X, y, z], [X, Y, z], [x, Y, z], [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]];
      const [j, k, l, m, n, o] = [u, u + d, u + d + w, u + d + w + w, u + d + w + d, u + d + w + d + w];
      const [a, b, c] = [v, v + d, v + d + h];
      const center = place([(x + X) / 2, (y + Y) / 2, (z + Z) / 2]);
      for (const [c0, u1, v1, u2, v2] of [
        [[5, 4, 0, 1], k, a, l, b], [[2, 3, 7, 6], l, b, m, a], [[0, 4, 7, 3], j, b, k, c],
        [[1, 0, 3, 2], k, b, l, c], [[5, 1, 2, 6], l, b, n, c], [[4, 5, 6, 7], n, b, o, c],
      ] satisfies ReadonlyArray<[ReadonlyArray<number>, number, number, number, number]>) {
        let pts = c0.map((i) => place(p[i]!));
        let uv: ReadonlyArray<UV> = [[u2, v1], [u1, v1], [u1, v2], [u2, v2]];
        let normal = cross(pts[0]!, pts[1]!, pts[2]!);
        if (Math.hypot(...normal) < 1e-9) continue;
        if (normal.reduce((s, e, i) => s + e * (pts[0]![i]! - center[i]!), 0) < 0) {
          pts = [...pts].reverse();
          uv = [...uv].reverse();
          normal = map3(normal, (e) => -e);
        }
        out.push({ pts, uv, img, sheet, side: nearest(normal), shade: true, cull: -1, color, alpha: false });
      }
    };
    const yaw: Record<string, number> = { south: 0, west: 90, north: 180, east: 270 };
    const turned = (degree: number) => (q: Vec): Vec => rotate(q, "y", -degree);
    const px = (q: Vec) => map3(q, (v) => v / 16);

    const chest = name.match(/^(waxed_)?(exposed_|weathered_|oxidized_)?(copper_chest)$|^(trapped_chest|ender_chest|chest)$/);
    if (chest) {
      const t = turned(yaw[props.facing!]!);
      const place = (o: Vec = [0, 0, 0]) => (q: Vec) => t(px(map3(q, (v, i) => v + o[i]!)));
      const kind = chest[3] ? (chest[2] ? `copper_${chest[2].slice(0, -1)}` : "copper") : CHESTS[name];
      const type = props.type ?? "single";
      const texture = `entity/chest/${kind}${type === "single" ? "" : `_${type}`}`;
      const [x, w] = type === "single" ? [1, 14] as const : type === "right" ? [1, 15] as const : [0, 15] as const;
      await box(texture, [0, 19], [x, 0, 1], [w, 10, 14], place());
      await box(texture, [0, 0], [x, 0, 0], [w, 5, 14], place([0, 9, 1]));
      await box(texture, [0, 0], type === "single" ? [7, -2, 14] : type === "right" ? [15, -2, 14] : [0, -2, 14], type === "single" ? [2, 4, 1] : [1, 4, 1], place([0, 9, 1]));
      return out;
    }
    if (name.endsWith("shulker_box")) {
      const color = name.slice(0, -"_shulker_box".length);
      const place = (q: Vec): Vec => {
        const p = px([q[0], 24 + q[1], q[2]]);
        let r: Vec = [p[0] + 0.5, 1.5 - p[1], 0.5 - p[2]];
        const f = props.facing;
        if (f === "down") r = rotate(r, "x", 180);
        else if (f !== "up") r = rotate(rotate(r, "x", 90), "y", -yaw[f!]!);
        return r;
      };
      const texture = `entity/shulker/shulker${name === "shulker_box" ? "" : `_${color}`}`;
      await box(texture, [0, 28], [-8, -8, -8], [16, 8, 16], place);
      await box(texture, [0, 0], [-8, -16, -8], [16, 12, 16], place);
      return out;
    }
    const bed = name.match(/^(.+)_bed$/);
    if (bed && (await this.faces(state)).length === 0) {
      const texture = `entity/bed/${bed[1]}`;
      const place = (q: Vec): Vec => {
        const p = px(q);
        // X 軸で 90 度、そのあと向きに合わせて回す
        const r: Vec = [p[0], 0.5625 - p[2], p[1]];
        return rotate(r, "y", -(yaw[props.facing!]! + 180));
      };
      await box(texture, [0, props.part === "head" ? 0 : 22], [0, 0, 0], [16, 16, 6], place);
      const z = props.part === "head" ? 0 : 13;
      for (const x of [0, 13]) await box(texture, [50, props.part === "head" ? 6 : 0], [x, z, 6], [3, 3, 3], place);
      return out;
    }
    const sign = name.match(/^(.+?)_(wall_hanging|hanging|wall)?_?sign$/);
    if (sign && this.mc.asset.has(`textures/entity/signs/${sign[1]}.png`)) {
      const wood = sign[1];
      const degree = props.rotation !== undefined ? Number(props.rotation) * 22.5 : yaw[props.facing!]!;
      const t = turned(degree);
      if (sign[2]?.includes("hanging")) {
        const texture = `entity/signs/hanging/${wood}`;
        const place = (q: Vec): Vec => {
          const p = px(q);
          return t([p[0] + 0.5, 0.625 - p[1], 0.5 - p[2]]);
        };
        await box(texture, [0, 12], [-7, 0, -1], [14, 10, 2], place);
        if (sign[2] === "wall_hanging") await box(texture, [0, 0], [-8, -6, -2], [16, 2, 4], place);
        for (const x of [-6.5, 3.5]) await box(texture, [0, 6], [x, -6, 0], [3, 6, 0], place);
        return out;
      }
      const wall = sign[2] === "wall";
      const place = (q: Vec): Vec => {
        const s = 2 / 3 / 16;
        return t([q[0] * s + 0.5, 0.5 - q[1] * s - (wall ? 0.3125 : 0), 0.5 - q[2] * s - (wall ? 0.4375 : 0)]);
      };
      await box(`entity/signs/${wood}`, [0, 0], [-12, -14, -1], [24, 12, 2], place);
      if (!wall) await box(`entity/signs/${wood}`, [0, 14], [-1, -2, -1], [2, 14, 2], place);
      return out;
    }
    const banner = name.match(/^(.+?)_(wall_)?banner$/);
    if (banner && DYES[banner[1]!] !== undefined) {
      const wall = banner[2] !== undefined;
      const t = turned(props.rotation !== undefined ? Number(props.rotation) * 22.5 : yaw[props.facing!]!);
      const place = (q: Vec): Vec => {
        const s = 2 / 3 / 16;
        return t([q[0] * s + 0.5, (wall ? -1 / 6 : 0.5) - q[1] * s - (wall ? 0.3125 : 0), 0.5 - q[2] * s - (wall ? 0.4375 : 0)]);
      };
      const texture = this.mc.asset.has("textures/entity/banner_base.png") ? "entity/banner_base" : "entity/banner/banner_base";
      if (!wall) await box(texture, [44, 0], [-1, -30, -1], [2, 42, 2], place);
      await box(texture, [0, 42], [-10, -32, -1], [20, 2, 2], place);
      await box(texture, [0, 0], [-10, -32, -2], [20, 40, 1], place, rgb(DYES[banner[1]!]!));
      return out;
    }
    const head = name.match(/^(player|skeleton|wither_skeleton|zombie|creeper|dragon|piglin)_(wall_)?(head|skull)$/);
    if (head) {
      const t = turned(props.rotation !== undefined ? Number(props.rotation) * 22.5 : yaw[props.facing!]!);
      const wall = head[2] !== undefined;
      const place = (q: Vec): Vec => t([0.5 + q[0] / 16, (wall ? 0.25 : 0) - q[1] / 16, 0.5 - q[2] / 16 - (wall ? 0.25 : 0)]);
      const mob = HEADS[head[1]!];
      const texture = state.skin ?? mob ?? "entity/player/wide/steve";
      await box(texture, [0, 0], [-4, -8, -4], [8, 8, 8], place);
      if (head[1] === "player" || head[1] === "zombie") await box(texture, [32, 0], [-4.25, -8.25, -4.25], [8, 8, 8], (q) => {
        // 帽子の層は少し大きい
        const s = 8.5 / 8;
        return place([(q[0] + 4.25) * s - 4.25, (q[1] + 8.25) * s - 8.25, (q[2] + 4.25) * s - 4.25]);
      });
      return out;
    }
    // 手に持ったときだけの形
    if (name === "shield") {
      const place = (q: Vec): Vec => px([q[0], -q[1], -q[2]]);
      const texture = ["entity/shield/shield_base_nopattern", "entity/shield_base_nopattern"].find((t) => this.mc.asset.has(`textures/${t}.png`))!;
      await box(texture, [0, 0], [-6, -11, -2], [12, 22, 1], place);
      await box(texture, [26, 0], [-1, -3, -1], [2, 6, 6], place);
      return out;
    }
    if (name === "trident") {
      const place = (q: Vec): Vec => px([q[0], -q[1], -q[2]]);
      const texture = ["entity/trident/trident", "entity/trident"].find((t) => this.mc.asset.has(`textures/${t}.png`))!;
      await box(texture, [0, 6], [-0.5, 2, -0.5], [1, 25, 1], place);
      await box(texture, [4, 0], [-1.5, 0, -0.5], [3, 2, 1], place);
      await box(texture, [4, 3], [-2.5, -3, -0.5], [1, 4, 1], place);
      await box(texture, [0, 0], [-0.5, -4, -0.5], [1, 4, 1], place);
      await box(texture, [4, 3], [1.5, -3, -0.5], [1, 4, 1], place);
      return out;
    }
    if (name === "decorated_pot") {
      const img = await this.image("entity/decorated_pot/decorated_pot_side");
      if (!img) return undefined;
      const faces = { east: 0, west: 1, south: 4, north: 5 };
      const [a, b] = [1 / 16, 15 / 16];
      const c: Record<string, ReadonlyArray<Vec>> = { east: [[b, 1, b], [b, 0, b], [b, 0, a], [b, 1, a]], west: [[a, 1, a], [a, 0, a], [a, 0, b], [a, 1, b]], south: [[a, 1, b], [a, 0, b], [b, 0, b], [b, 1, b]], north: [[b, 1, a], [b, 0, a], [a, 0, a], [a, 1, a]] };
      for (const [k, side] of Object.entries(faces)) out.push({ pts: c[k]!, uv: [[1, 0], [1, 16], [15, 16], [15, 0]], img, side, shade: true, cull: -1 });
      out.push({ pts: [[a, 1, a], [a, 1, b], [b, 1, b], [b, 1, a]], uv: [[1, 1], [1, 15], [15, 15], [15, 1]], img, side: 2, shade: true, cull: -1 });
      return out;
    }
    return undefined;
  }
}
