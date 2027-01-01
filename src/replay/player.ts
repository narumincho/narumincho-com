// 参加者の体 (Minecraft のモデルにスキンを貼ったもの) と、アイテム
import * as THREE from "three";
import { map3 } from "../lib/tuple.ts";
import type { Item, ReplayData, Track } from "./data.ts";
import { TEAMS, teamAt } from "./scoreboard.ts";
import { label, NameTag } from "./tags.ts";
import { itemName, t as say } from "./words.ts";
import type { World } from "./world.ts";

/** スキンの 1 ピクセルの長さ (ブロック) */
const PX = 1.8 / 32;
const RAD = Math.PI / 180;

export const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
const lerpAngle = (a: number, b: number, f: number) => a + wrap(b - a) * f;

export interface State {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  on: boolean;
  crouch: boolean;
  lying: boolean;
  sitting: boolean;
  /** エリトラで飛んでいる */
  flying: boolean;
  /** 使っているもの (弓を引く・望遠鏡をのぞく・食べるなど) を持つ手 */
  using?: "hand" | "offhand";
}

type Part = "head" | "body" | "armR" | "armL" | "legR" | "legL";
/** 防具を着ける場所 */
type Wear = "head" | "chest" | "legs" | "feet";
type Slot = Wear | "hand" | "offhand";

/** 防具の形。[付くところ, テクスチャの u, v, 幅, 高さ, 奥行き, 付け根から中心までの高さ, 体からの浮き, 左右反転] */
const ARMOR: Record<Wear, ReadonlyArray<[Part, number, number, number, number, number, number, number, boolean?]>> = {
  head: [["head", 0, 0, 8, 8, 8, 4, 1], ["head", 32, 0, 8, 8, 8, 4, 1.5]],
  chest: [["body", 16, 16, 8, 12, 4, -6, 1], ["armR", 40, 16, 4, 12, 4, -4, 1], ["armL", 40, 16, 4, 12, 4, -4, 1, true]],
  legs: [["body", 16, 16, 8, 12, 4, -6, 0.5], ["legR", 0, 16, 4, 12, 4, -6, 0.4], ["legL", 0, 16, 4, 12, 4, -6, 0.4, true]],
  feet: [["legR", 0, 16, 4, 12, 4, -6, 0.9], ["legL", 0, 16, 4, 12, 4, -6, 0.9, true]],
};

const boxGeometry = (W: number, H: number, u: number, v: number, w: number, h: number, d: number, grow: number, mirror: boolean) => {
  const [x, y, z] = [(w / 2 + grow) * PX, (h / 2 + grow) * PX, (d / 2 + grow) * PX];
  // 画像の左上・右上・右下・左下の順の角。顔は +z を向き、右手は -x
  const faces: ReadonlyArray<[ReadonlyArray<ReadonlyArray<number>>, number, number, number, number]> = [
    [[[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]], u + d, v, w, d],
    [[[-x, -y, z], [x, -y, z], [x, -y, -z], [-x, -y, -z]], u + d + w, v, w, d],
    [[[-x, y, -z], [-x, y, z], [-x, -y, z], [-x, -y, -z]], mirror ? u + d + w : u, v + d, d, h],
    [[[-x, y, z], [x, y, z], [x, -y, z], [-x, -y, z]], u + d, v + d, w, h],
    [[[x, y, z], [x, y, -z], [x, -y, -z], [x, -y, z]], mirror ? u : u + d + w, v + d, d, h],
    [[[x, y, -z], [-x, y, -z], [-x, -y, -z], [x, -y, -z]], u + 2 * d + w, v + d, w, h],
  ];
  const p: number[] = [];
  const uv: number[] = [];
  for (const [c, tx, ty, tw, th] of faces) {
    let [u0, u1] = [tx / W, (tx + tw) / W];
    if (mirror) [u0, u1] = [u1, u0];
    const [v0, v1] = [1 - ty / H, 1 - (ty + th) / H];
    const t = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 3, 2, 0, 2, 1]) {
      p.push(...c[i]!);
      uv.push(...t[i]!);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
};

/** スキンが分からない人の、無地の体 */
const plainSkin = (color: string) => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const fill = (style: string, ...rects: ReadonlyArray<[number, number, number, number]>) => {
    g.fillStyle = style;
    for (const r of rects) g.fillRect(...r);
  };
  fill("#c99a72", [0, 0, 32, 16]);
  fill("#4a3222", [8, 0, 8, 8], [0, 8, 32, 2], [24, 8, 8, 8]);
  fill("#1c1c22", [9, 12, 2, 1], [13, 12, 2, 1]);
  fill(color, [16, 16, 24, 16], [40, 16, 16, 16], [32, 48, 16, 16]);
  fill("#c99a72", [44, 28, 8, 4], [36, 60, 8, 4]);
  fill("#2d3550", [0, 16, 16, 16], [16, 48, 16, 16]);
  return c;
};

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });

const pixelTexture = (img: HTMLImageElement | HTMLCanvasElement) => {
  const t = new THREE.Texture(img);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
};

/** 絵の縁の外の画素を拾って、箱の角に線が出ることがないようにする */
export const centroid = (shader: { vertexShader: string; fragmentShader: string }) => {
  for (const [stage, name] of [["vertexShader", "uv_pars_vertex"], ["fragmentShader", "uv_pars_fragment"]] as const) {
    shader[stage] = shader[stage].replace(`#include <${name}>`, THREE.ShaderChunk[name].replace("varying vec2 vMapUv", "centroid varying vec2 vMapUv"));
  }
};
/** スキンや防具の絵を貼る材質 */
const skinMaterial = (map: THREE.Texture, options: THREE.MeshBasicMaterialParameters = {}) => {
  const m = new THREE.MeshBasicMaterial({ map, ...options });
  m.onBeforeCompile = centroid;
  return m;
};

const SHADES: ReadonlyArray<number> = [0.8, 0.8, 1, 0.55, 0.66, 0.66];
const shaded = (w: number, h: number, d: number, color: string) => {
  const g = new THREE.BoxGeometry(w * PX, h * PX, d * PX).toNonIndexed();
  const c = new THREE.Color(color);
  g.setAttribute("color", new THREE.Float32BufferAttribute(SHADES.flatMap((s) => Array.from({ length: 6 }, () => [c.r * s, c.g * s, c.b * s]).flat()), 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
};

/** 絵を立体にするときの、面ごとの明るさ: 表と裏, 左右, 上, 下 */
const ICON_SHADES = [1, 0.78, 0.92, 0.62] as const;
/** 模型 (頭や眼鏡) を手に持つときの置き方。ゲームの、ブロックの持ち方と同じ */
const HOLD_BLOCK: ReadonlyArray<number> = [75, 45, 0, 0, 2.5 / 16, 0, 0.375, 0.375, 0.375];
const HOLD_LAMP: ReadonlyArray<number> = [0, 0, 0, 0.5 / 16, 1.5 / 16, 0, 0.25, 0.25, 0.25];


export class Items {
  readonly #world: World;
  readonly #base: string;
  readonly #gear = new Map<string, Promise<THREE.MeshBasicMaterial>>();
  readonly #shapes = new Map<Item, THREE.BufferGeometry>();
  readonly #material: THREE.MeshBasicMaterial;
  constructor(world: World, base: string) {
    this.#world = world;
    this.#base = base;
    this.#material = new THREE.MeshBasicMaterial({ vertexColors: true, map: world.atlas, alphaTest: 0.1, side: THREE.DoubleSide });
  }
  /** 防具・エリトラ・マントのテクスチャ (64x32) を貼った箱を、読み込めしだい group に足す */
  addGear(group: THREE.Object3D, file: string, box: [u: number, v: number, w: number, h: number, d: number, grow: number, mirror: boolean], x: number, y: number, z: number) {
    let material = this.#gear.get(file);
    if (!material) {
      material = loadImage(`${this.#base}gear/${file}`).then((img) => skinMaterial(pixelTexture(img), { alphaTest: 0.1, side: THREE.DoubleSide }));
      this.#gear.set(file, material);
    }
    void material.then((m) => {
      const mesh = new THREE.Mesh(boxGeometry(64, 32, ...box), m);
      mesh.position.set(x * PX, y * PX, z * PX);
      group.add(mesh);
    }, () => {});
  }
  /** 1 辺が 1 の、中心が原点の形。ブロックはその形、絵は 1 画素の厚みの板にする */
  #shape(it: Item): THREE.BufferGeometry | undefined {
    const made = this.#shapes.get(it);
    if (made) return made;
    const [position, uv, color]: [number[], number[], number[]] = [[], [], []];
    /** 左上・左下・右下・右上の順の角 */
    const quad = (points: ReadonlyArray<ReadonlyArray<number>>, uvs: ReadonlyArray<ReadonlyArray<number>>, tint: number | ReadonlyArray<number> | undefined, shade: number) => {
      const c = Array.isArray(tint) ? tint.map((v) => v / 255) : [1, 1, 1];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        position.push(...points[i]!.map((v) => v - 0.5));
        uv.push(...uvs[i]!);
        color.push(...c.map((v) => v * shade));
      }
    };
    if (it.tb) {
      const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
      const [p, t] = [box.getAttribute("position"), box.getAttribute("uv")];
      for (let i = 0; i < 36; i++) {
        const f = Math.floor(i / 6);
        const tint = it.tm?.[f];
        position.push(p.getX(i), p.getY(i), p.getZ(i));
        uv.push(...this.#world.tileUV(it.tb[f]!, t.getX(i), 1 - t.getY(i)));
        color.push(...(Array.isArray(tint) ? tint.map((v) => v / 255) : [1, 1, 1]).map((v) => v * SHADES[f]!));
      }
    } else if (it.q) {
      for (let i = 0, n = 0; i < it.q.length; i += 21, n++) {
        const corner = [0, 1, 2, 3].map((k) => it.q!.slice(i + 1 + k * 5, i + 6 + k * 5));
        quad(corner.map((c) => c.slice(0, 3)), corner.map((c) => this.#world.pixelUV(c[3]!, c[4]!)), it.qt?.[n], SHADES[it.q[i]!]!);
      }
    } else if (it.m) {
      const n = it.m.length;
      const pixel = (x: number, y: number) => (it.ts ? this.#world.pixelUV(it.ts[0] + x, it.ts[1] + y) : this.#world.tileUV(it.ti!, x / n, y / n));
      const solid = (x: number, y: number) => x >= 0 && x < n && y >= 0 && y < n && Math.floor(it.m![y]! / 2 ** x) % 2 === 1;
      const [back, front] = [7.5 / 16, 8.5 / 16];
      const whole = [pixel(0, 0), pixel(0, n), pixel(n, n), pixel(n, 0)];
      for (const z of [front, back]) quad([[0, 1, z], [0, 0, z], [1, 0, z], [1, 1, z]], whole, undefined, ICON_SHADES[0]);
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          if (!solid(x, y)) continue;
          const [l, r, t, b] = [x / n, (x + 1) / n, 1 - y / n, 1 - (y + 1) / n];
          // ふちの面は、その画素のまんなかの色で塗る
          const c = Array.from({ length: 4 }, () => pixel(x + 0.5, y + 0.5));
          if (!solid(x - 1, y)) quad([[l, t, back], [l, b, back], [l, b, front], [l, t, front]], c, undefined, ICON_SHADES[1]);
          if (!solid(x + 1, y)) quad([[r, t, front], [r, b, front], [r, b, back], [r, t, back]], c, undefined, ICON_SHADES[1]);
          if (!solid(x, y - 1)) quad([[l, t, back], [l, t, front], [r, t, front], [r, t, back]], c, undefined, ICON_SHADES[2]);
          if (!solid(x, y + 1)) quad([[l, b, front], [l, b, back], [r, b, back], [r, b, front]], c, undefined, ICON_SHADES[3]);
        }
      }
    } else return undefined;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    this.#shapes.set(it, g);
    return g;
  }
  /** 置かれているアイテム。size はブロックの 1 辺で、絵は少し大きくする */
  model(it: Item, size: number): THREE.Object3D {
    if (it.k === "lamp" || (it.k === "head" && it.skin)) {
      // かぶったときの形を、まんなかが原点に来るように置く
      const hat = this.hat(it);
      hat.scale.setScalar(size / (8 * PX));
      hat.position.y = (it.k === "lamp" ? -5.1 : -4) * PX * hat.scale.y;
      return new THREE.Group().add(hat);
    }
    const shape = this.#shape(it);
    if (!shape) return shaded((size / PX) * 0.8, (size / PX) * 0.8, (size / PX) * 0.8, "#c9b28f");
    const mesh = new THREE.Mesh(shape, this.#material);
    mesh.scale.setScalar(it.m ? size * 1.6 : size);
    return mesh;
  }
  /** 手に持ったもの。原点は肩で、腕は下へ伸びている */
  held(it: Item, left: boolean): THREE.Object3D {
    const g = new THREE.Group();
    const shape = this.#shape(it);
    const toy = it.k === "lamp" || it.k === "glasses" || (it.k === "head" && it.skin !== undefined);
    if (toy) {
      const hat = this.hat(it);
      hat.scale.setScalar(1 / ((it.k === "lamp" ? 9.2 : 16) * PX));
      hat.position.y = it.k === "lamp" ? -4 / 9.2 : -0.5;
      g.add(hat);
    } else if (shape) g.add(new THREE.Mesh(shape, this.#material));
    const [rx, ry, rz, x, y, z, sx, sy, sz] = (it.k === "lamp" ? HOLD_LAMP : it.k === "glasses" ? undefined : ((left ? it.hold?.[1] : undefined) ?? it.hold?.[0])) ?? HOLD_BLOCK;
    // 左手では、左右を反対にする
    const side = left ? -1 : 1;
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx! * RAD, ry! * RAD * side, rz! * RAD * side, "XYZ"));
    // ゲームのモデルは上下と前後が逆なので、X 軸で 180 度回してから、ゲームと同じ順に手の位置へ移す
    g.matrixAutoUpdate = false;
    g.matrix
      .makeScale(16 * PX, 16 * PX, 16 * PX)
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
      .multiply(new THREE.Matrix4().makeTranslation(0, 2 / 16, -10 / 16))
      .multiply(new THREE.Matrix4().compose(new THREE.Vector3(x! * side, y!, z!), turn, new THREE.Vector3(sx!, sy!, sz!)));
    return g;
  }
  /** 頭にかぶったもの。原点は首 */
  hat(it: Item): THREE.Object3D {
    const g = new THREE.Group();
    const put = (m: THREE.Object3D, x: number, y: number, z: number) => {
      m.position.set(x * PX, y * PX, z * PX);
      g.add(m);
    };
    if (it.k === "lamp") {
      // パトランプ。レッドストーンブロックと同じように、頭がすっぽり中に入る。
      // 録画にはサーバーのリソースパックの名前しか無いので、大きさだけ合わせて、似た形を作る
      put(shaded(10.4, 4, 10.4, "#2b2b33"), 0, 1.4, 0);
      put(shaded(9.2, 7.5, 9.2, "#ff2a2a"), 0, 7.15, 0);
      put(shaded(9.5, 1.2, 9.5, "#ff8a7a"), 0, 8.4, 0);
    } else if (it.k === "glasses") {
      for (const x of [-2, 2]) put(shaded(3, 2, 0.6, "#1b1b22"), x, 3.6, 4.4);
      put(shaded(1.2, 0.5, 0.6, "#1b1b22"), 0, 4.1, 4.4);
    } else if (it.k === "head" && it.skin) {
      void loadImage(`${this.#base}skins/${it.skin}`).then((img) => {
        const map = pixelTexture(img);
        const h = img.height;
        put(new THREE.Mesh(boxGeometry(64, h, 0, 0, 8, 8, 8, 0.7, false), skinMaterial(map)), 0, 4, 0);
        put(new THREE.Mesh(boxGeometry(64, h, 32, 0, 8, 8, 8, 1, false), skinMaterial(map, { alphaTest: 0.5 })), 0, 4, 0);
      });
    } else put(this.model(it, 10 * PX), 0, it.m ? 10 : 4, 0);
    return g;
  }
}

export class Player {
  readonly root = new THREE.Group();
  readonly info: ReplayData["players"][number];
  readonly #track: Track;
  readonly #last: number;
  readonly #items: Items;
  readonly #data: ReplayData;
  readonly #tag: NameTag;
  readonly #oniTag: NameTag;
  /** チームの色の名札。チームの無い回では空 */
  readonly #teamTags: ReadonlyArray<NameTag>;
  #model = new THREE.Group();
  #parts!: Record<Part, THREE.Group>;
  /** いま着けているもの */
  readonly #worn = new Map<Slot, { item: number; models: ReadonlyArray<THREE.Object3D> }>();
  #cape?: THREE.Group;
  #wings?: { group: THREE.Group; left: THREE.Group; right: THREE.Group };
  // 歩き方 (tick ごと): 手足の振りの位置と大きさ、体の向き
  readonly #swing: Float32Array;
  readonly #amount: Float32Array;
  readonly #body: Float32Array;
  /** マントの揺れ (tick ごと): 前後と左右の傾き (度) */
  readonly #capeLift: Float32Array;
  readonly #capeSway: Float32Array;

  constructor(data: ReplayData, index: number, track: Track, items: Items, base: string) {
    this.info = data.players[index]!;
    this.#data = data;
    this.#track = track;
    this.#last = data.ticks;
    this.#items = items;
    this.#tag = new NameTag(this.info.name);
    this.#oniTag = new NameTag(`${say("鬼", "Seeker", "Ĉasanto")}  ${this.info.name}`, "#d3202f");
    this.#teamTags = this.info.team ? TEAMS.map(({ color }) => new NameTag(this.info.name, color)) : [];
    this.root.add(...[this.#tag, this.#oniTag, ...this.#teamTags].map((tag) => tag.group), this.#model);
    let hue = 0;
    for (const ch of this.info.name) hue = (hue * 31 + ch.charCodeAt(0)) >>> 0;
    this.#build(plainSkin(`hsl(${hue % 360}, 75%, 55%)`));
    if (this.info.skin) void loadImage(`${base}skins/${this.info.skin}`).then((img) => this.#build(img), () => {});

    // ゲームと同じように、歩いた長さで手足を振り、体は進む向きへ回る (頭は体から 50 度まで)
    const n = this.#last + 1;
    this.#swing = new Float32Array(n);
    this.#amount = new Float32Array(n);
    this.#body = new Float32Array(n);
    this.#capeLift = new Float32Array(this.info.cape ? n : 0);
    this.#capeSway = new Float32Array(this.info.cape ? n : 0);
    // マントは、体の位置を少し遅れて追いかける点のほうへなびく
    let [cx, cy, cz, walked, bob] = [track.x[0]!, track.y[0]!, track.z[0]!, 0, 0];
    let [pos, amount, body] = [0, 0, track.yaw[0]!];
    for (let i = 0; i < n; i++) {
      const h = Math.max(0, i - 1);
      const [dx, dz, yaw] = [track.x[i]! - track.x[h]!, track.z[i]! - track.z[h]!, track.yaw[i]!];
      let d = track.flags[i]! & track.flags[h]! & 1 && !(track.flags[i]! & 8) ? dx * dx + dz * dz : 0;
      if (d > 25) {
        d = 0;
        body = yaw;
      }
      amount += (Math.min(Math.sqrt(d) * 4, 1) - amount) * 0.4;
      pos += amount;
      let target = body;
      if (d > 0.0025) {
        target = Math.atan2(dz, dx) / RAD - 90;
        if (Math.abs(wrap(yaw - target)) > 95) target -= 180;
      }
      body += wrap(target - body) * 0.3;
      const rel = wrap(yaw - body);
      if (Math.abs(rel) > 50) body += rel - Math.sign(rel) * 50;
      body = wrap(body);
      this.#swing[i] = pos;
      this.#amount[i] = amount;
      this.#body[i] = body;
      if (!this.info.cape) continue;
      const y = track.y[i]!;
      const lag = [track.x[i]! - cx, y - cy, track.z[i]! - cz];
      [cx, cy, cz] = map3([cx, cy, cz], (v, k) => v + lag[k]! * (Math.abs(lag[k]!) > 10 ? 1 : 0.25));
      const step = Math.sqrt(d);
      walked += step * 0.6;
      bob += (Math.min(0.1, y === track.y[h]! ? step : 0) - bob) * 0.4;
      const [ox, oy, oz] = [cx - track.x[i]!, cy - y, cz - track.z[i]!];
      const [s, c] = [Math.sin(body * RAD), -Math.cos(body * RAD)];
      this.#capeLift[i] = Math.max(0, Math.min(150, (ox * s + oz * c) * 100)) / 2 + Math.max(-6, Math.min(32, oy * 10)) + Math.sin(walked * 6) * 32 * bob;
      this.#capeSway[i] = Math.max(-20, Math.min(20, (ox * c - oz * s) * 100)) / 2;
    }
  }

  #build(img: HTMLImageElement | HTMLCanvasElement) {
    const legacy = img.height === 32;
    const map = pixelTexture(img);
    const base = skinMaterial(map);
    const over = skinMaterial(map, { alphaTest: 0.5, side: THREE.DoubleSide });
    const arm = this.info.slim && !legacy ? 3 : 4;
    const model = new THREE.Group();
    type Box = [THREE.Material, number, number, number, number, number, number, boolean?];
    /** bit: 上に重なっているところの、スキンの表示設定での番号 */
    const part = (x: number, y: number, pivot: number, bit: number, inner: Box, outer?: Box) => {
      const g = new THREE.Group();
      g.position.set(x * PX, y * PX, 0);
      for (const b of [inner, (legacy && inner[3] !== 8) || (this.info.hidden ?? 0) & bit ? undefined : outer]) {
        if (!b) continue;
        const [material, u, v, w, h, d, grow, mirror = false] = b;
        const m = new THREE.Mesh(boxGeometry(img.width, img.height, u, v, w, h, d, grow, mirror), material);
        m.position.y = pivot * PX;
        g.add(m);
      }
      model.add(g);
      return g;
    };
    this.#parts = {
      head: part(0, 24, 4, 64, [base, 0, 0, 8, 8, 8, 0], [over, 32, 0, 8, 8, 8, 0.5]),
      body: part(0, 24, -6, 2, [base, 16, 16, 8, 12, 4, 0], legacy ? undefined : [over, 16, 32, 8, 12, 4, 0.25]),
      armR: part(-(4 + arm / 2), 22, -4, 8, [base, 40, 16, arm, 12, 4, 0], [over, 40, 32, arm, 12, 4, 0.25]),
      armL: part(4 + arm / 2, 22, -4, 4, legacy ? [base, 40, 16, 4, 12, 4, 0, true] : [base, 32, 48, arm, 12, 4, 0], [over, 48, 48, arm, 12, 4, 0.25]),
      legR: part(-2, 12, -6, 32, [base, 0, 16, 4, 12, 4, 0], [over, 0, 32, 4, 12, 4, 0.25]),
      legL: part(2, 12, -6, 16, legacy ? [base, 0, 16, 4, 12, 4, 0, true] : [base, 16, 48, 4, 12, 4, 0], [over, 0, 48, 4, 12, 4, 0.25]),
    };
    for (const arm of [this.#parts.armR, this.#parts.armL]) arm.rotation.order = "ZYX";
    if (legacy) this.#parts.head.add(new THREE.Mesh(boxGeometry(64, 32, 32, 0, 8, 8, 8, 0.5, false).translate(0, 4 * PX, 0), over));
    this.root.remove(this.#model);
    this.#model = model;
    this.root.add(model);
    if (this.info.cape) {
      this.#cape = new THREE.Group();
      this.#cape.rotation.order = "XZY";
      this.#cape.position.set(0, 24 * PX, -2 * PX);
      const cloth = new THREE.Group();
      this.#items.addGear(cloth, this.info.cape, [0, 0, 10, 16, 1, 0, false], 0, -8, 0.5);
      this.#cape.add(cloth);
      model.add(this.#cape);
    }
    // 着けていたものは、次に描くときに新しい体へ付け直す
    this.#worn.clear();
  }

  /** slot に着けているものを替える */
  #wear(slot: Slot, item: number) {
    for (const o of this.#worn.get(slot)?.models ?? []) o.removeFromParent();
    if (slot === "chest") this.#wings = undefined;
    const models: THREE.Object3D[] = [];
    this.#worn.set(slot, { item, models });
    const it = this.#data.items[item];
    if (!it) return;
    const attach = (parent: THREE.Object3D, o: THREE.Object3D) => {
      parent.add(o);
      models.push(o);
    };
    if (slot === "hand" || slot === "offhand") {
      const left = (slot === "hand") === (this.info.lefty === true);
      attach(this.#parts[left ? "armL" : "armR"], this.#items.held(it, left));
    } else if (slot === "head" && it.k !== "helmet") attach(this.#parts.head, this.#items.hat(it));
    else if (it.gear && it.k === "elytra") {
      const wing = (side: 1 | -1) => {
        const g = new THREE.Group();
        g.rotation.order = "ZYX";
        // マントを持っている人のエリトラは、マントの柄になる
        this.#items.addGear(g, this.info.cape ?? it.gear!, [22, 0, 10, 20, 2, 1, side < 0], -5 * side, -10, -1);
        return g;
      };
      this.#wings = { group: new THREE.Group(), left: wing(1), right: wing(-1) };
      this.#wings.group.position.set(0, 24 * PX, -2 * PX);
      this.#wings.group.add(this.#wings.left, this.#wings.right);
      attach(this.#model, this.#wings.group);
    } else if (it.gear) {
      for (const [part, u, v, w, h, d, pivot, grow, mirror = false] of ARMOR[slot]) {
        const g = new THREE.Group();
        // 腕の細いスキンでも、防具の腕は太いまま
        const x = part === "armR" || part === "armL" ? Math.sign(this.#parts[part].position.x) * (6 - Math.abs(this.#parts[part].position.x) / PX) : 0;
        this.#items.addGear(g, it.gear, [u, v, w, h, d, grow, mirror], x, pivot, 0);
        attach(this.#parts[part], g);
      }
    }
  }

  /** 名札を除いた、体と頭にかぶっているもの */
  get model(): THREE.Object3D {
    return this.#model;
  }

  state(t: number): State {
    const k = this.#track;
    const i = Math.max(0, Math.min(this.#last, Math.floor(t)));
    const j = Math.min(this.#last, i + 1);
    // 瞬間移動は、間をつながない
    const far = Math.abs(k.x[j]! - k.x[i]!) + Math.abs(k.y[j]! - k.y[i]!) + Math.abs(k.z[j]! - k.z[i]!) > 8;
    const f = far ? 0 : Math.max(0, Math.min(1, t - i));
    const mix = (a: Float32Array) => a[i]! + (a[j]! - a[i]!) * f;
    const flags = k.flags[i]!;
    return {
      x: mix(k.x), y: mix(k.y), z: mix(k.z), yaw: lerpAngle(k.yaw[i]!, k.yaw[j]!, f), pitch: mix(k.pitch),
      on: (flags & 1) !== 0, crouch: (flags & 2) !== 0, lying: (flags & 4) !== 0, sitting: (flags & 8) !== 0, flying: (flags & 16) !== 0,
      using: flags & 32 ? (flags & 64 ? "offhand" : "hand") : undefined,
    };
  }
  isOni(t: number) {
    return this.info.oni.some(([a, b]) => t >= a && t < b);
  }
  /** 着ている上着のチーム */
  team(t: number) {
    return teamAt(this.info, t);
  }
  /** その場所に着けているものや、手に持っているもの (アイテムの番号)。なければ -1 */
  wornAt(slot: Slot, t: number) {
    let k = -1;
    for (const [at, v] of this.info[slot] ?? []) {
      if (at > t) break;
      k = v;
    }
    return k;
  }

  /** 手に持っているものに合わせた腕の形。数値はゲームと同じ */
  #hold(slot: "hand" | "offhand", item: Item, using: boolean, crouch: boolean) {
    const { head, armL, armR } = this.#parts;
    const left = (slot === "hand") === (this.info.lefty === true);
    const [arm, other, side] = left ? [armL, armR, -1] : [armR, armL, 1];
    const [up, turn] = [head.rotation.x, head.rotation.y];
    const pose = !using ? "" : item.id.endsWith("_spear") ? "spear" : item.id;
    if (pose === "bow" || pose === "crossbow") {
      const [near, far] = pose === "bow" ? [0.1, 0.5] : [0.3, 0.6];
      arm.rotation.set(up - Math.PI / 2, turn + near * side, 0);
      other.rotation.set(up - Math.PI / 2, turn - far * side, 0);
    } else if (pose === "spyglass") arm.rotation.set(Math.max(-2.4, up - 1.92 - (crouch ? 0.262 : 0)), turn + 0.262 * side, 0);
    else if (pose === "goat_horn") arm.rotation.set(Math.max(-1.2, Math.min(1.2, up)) - 1.484, turn + 0.524 * side, 0);
    else if (pose === "spear") arm.rotation.set(up - Math.PI / 2, turn, 0);
    else if (pose === "trident") arm.rotation.x = arm.rotation.x / 2 - Math.PI;
    else if (pose === "shield") arm.rotation.set(arm.rotation.x / 2 - 0.942, 0.524 * side, 0);
    else arm.rotation.x = arm.rotation.x / 2 - Math.PI / 10;
  }

  /** labelSize: 名札の大きさ (遠くからでも読めるように、離れたら大きくする) */
  pose(t: number, s: State, labelsBehindWalls: boolean, labelSize: number) {
    const i = Math.max(0, Math.min(this.#last, Math.floor(t)));
    const j = Math.min(this.#last, i + 1);
    const f = Math.max(0, Math.min(1, t - i));
    const body = lerpAngle(this.#body[i]!, this.#body[j]!, f);
    const swing = this.#swing[i]! + (this.#swing[j]! - this.#swing[i]!) * f;
    const amount = this.#amount[i]! + (this.#amount[j]! - this.#amount[i]!) * f;
    const { head, body: chest, armL, armR, legL, legR } = this.#parts;
    const c = Math.cos(swing * 0.6662) * amount;
    legR.rotation.x = c * 1.4;
    legL.rotation.x = -c * 1.4;
    armR.rotation.set(-c, 0, 0);
    armL.rotation.set(c, 0, 0);
    legR.rotation.y = legL.rotation.y = 0;
    head.rotation.order = "YXZ";
    head.rotation.x = s.pitch * RAD;
    head.rotation.y = -wrap(s.yaw - body) * RAD;
    const crouch = s.crouch && !s.sitting && !s.lying;
    chest.rotation.x = crouch ? 0.5 : 0;
    chest.position.y = (crouch ? 20.8 : 24) * PX;
    head.position.y = (crouch ? 19.8 : 24) * PX;
    armR.position.y = armL.position.y = (crouch ? 18.8 : 22) * PX;
    legR.position.z = legL.position.z = crouch ? -4 * PX : 0;
    if (s.sitting) {
      legR.rotation.x = legL.rotation.x = -1.41;
      legR.rotation.y = -0.31;
      legL.rotation.y = 0.31;
      armR.rotation.x -= 0.63;
      armL.rotation.x -= 0.63;
    }
    for (const slot of ["head", "chest", "legs", "feet", "hand", "offhand"] as const) {
      let item = this.wornAt(slot, t);
      if (slot === s.using) item = this.#data.items[item]?.use ?? item;
      if (item !== (this.#worn.get(slot)?.item ?? -1)) this.#wear(slot, item);
    }
    // 両手を使うもの (弓など) を持つ手をあとにする
    for (const slot of s.using === "offhand" ? (["hand", "offhand"] as const) : (["offhand", "hand"] as const)) {
      const item = this.#data.items[this.#worn.get(slot)?.item ?? -1];
      if (item) this.#hold(slot, item, slot === s.using, crouch);
    }
    if (crouch) {
      armR.rotation.x += 0.4;
      armL.rotation.x += 0.4;
    }
    // はう・寝る・泳ぐは、うつぶせに倒す
    this.#model.rotation.x = s.lying ? Math.PI / 2 : 0;
    this.#model.position.set(0, s.lying ? 0.2 : crouch ? -0.125 : 0, s.lying ? -0.9 : 0);
    if (s.lying) head.rotation.x -= 1.2;
    this.root.position.set(s.x, s.y, s.z);
    this.root.rotation.y = -body * RAD;

    if (this.#cape) {
      this.#cape.visible = !this.#wings;
      const lift = this.#capeLift[i]! + (this.#capeLift[j]! - this.#capeLift[i]!) * f + 6 + (crouch ? 25 : 0);
      const sway = this.#capeSway[i]! + (this.#capeSway[j]! - this.#capeSway[i]!) * f;
      this.#cape.rotation.set(lift * RAD, (sway - 180) * RAD, -sway * RAD);
      // 胸当てを着けていると、その厚みだけ外へ出る
      const armored = (this.#worn.get("chest")?.item ?? -1) >= 0;
      const [down, back] = armored ? (crouch ? [0.8, 0.3] : [-0.85, -1.1]) : crouch ? [1.85, 1.4] : [0, 0];
      this.#cape.children[0]!.position.set(0, -down * PX, -back * PX);
    }
    if (this.#wings) {
      let [lift, open, turn, down] = crouch ? [0.698, 0.785, 0.087, 3] : [0.262, 0.262, 0, 0];
      if (s.flying) {
        // 落ちていくほど、つばさをたたむ
        const k = this.#track;
        const v = [k.x[j]! - k.x[i]!, k.y[j]! - k.y[i]!, k.z[j]! - k.z[i]!] as const;
        const o = v[1] < 0 ? 1 - (-v[1] / Math.hypot(...v)) ** 1.5 : 1;
        [lift, open] = [o * 0.349 + (1 - o) * lift, o * 1.571 + (1 - o) * open];
      }
      const { left, right } = this.#wings;
      left.position.set(5 * PX, -down * PX, 0);
      right.position.set(-5 * PX, -down * PX, 0);
      left.rotation.set(lift, -turn, open);
      right.rotation.set(lift, turn, -open);
    }
    const team = this.team(t);
    const shown = this.isOni(t) ? this.#oniTag : team === undefined ? this.#tag : this.#teamTags[team];
    for (const tag of [this.#tag, this.#oniTag, ...this.#teamTags]) {
      tag.group.visible = tag === shown;
      tag.place(s.lying ? 0.8 : 2.1, s.lying ? 0.35 : crouch ? 1.21 : 1.575, labelSize);
      tag.always = labelsBehindWalls;
    }
  }
}

/** 落ちているアイテム */
export class Drops {
  readonly group = new THREE.Group();
  readonly #list: { d: ReplayData["drops"][number]; g: THREE.Group; model: THREE.Object3D; tag: THREE.Sprite }[] = [];
  constructor(data: ReplayData, items: Items) {
    for (const d of data.drops) {
      const it = data.items[d.i]!;
      const g = new THREE.Group();
      const model = items.model(it, 0.25);
      const tag = label(itemName(it) + (d.n > 1 ? ` ×${d.n}` : ""));
      tag.scale.multiplyScalar(0.62);
      tag.position.y = 0.5;
      tag.material.depthTest = true;
      g.add(model, tag);
      this.#list.push({ d, g, model, tag });
    }
  }
  sync(t: number, camera: THREE.Vector3) {
    for (const { d, g, model, tag } of this.#list) {
      const on = t >= d.t0 && t < d.t1;
      if (on !== (g.parent !== null)) on ? this.group.add(g) : g.removeFromParent();
      if (!on) continue;
      let j = 0;
      while (j + 1 < d.p.length && d.p[j + 1]![0] <= t) j++;
      const a = d.p[j]!;
      const b = d.p[j + 1] ?? a;
      const f = b === a ? 0 : (t - a[0]) / (b[0] - a[0]);
      g.position.set(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f);
      model.rotation.y = t * 0.05;
      model.position.y = 0.2 + Math.sin(t * 0.1) * 0.05;
      tag.visible = g.position.distanceToSquared(camera) < 144;
    }
  }
}
