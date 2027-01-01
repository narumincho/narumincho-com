// ブロックの世界を、光と影を計算して 16 ブロックごとのメッシュにする
import * as THREE from "three";
import type { Replay, ReplayData } from "./data.ts";

/** 面の向きと角。明るさは Minecraft と同じ */
const FACES = [
  { d: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], s: 0.6 },
  { d: [-1, 0, 0], c: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], s: 0.6 },
  { d: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1 },
  { d: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.5 },
  { d: [0, 0, 1], c: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]], s: 0.8 },
  { d: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], s: 0.8 },
] as const;
/** 角ごとの、面に沿った 2 つの向き (まわりの影を見るため) */
const CORNERS = FACES.map((f) =>
  f.c.map((c) => {
    const axes = [0, 1, 2].filter((a) => f.d[a] === 0);
    return axes.map((a) => [0, 1, 2].map((k) => (k === a ? (c[a] ? 1 : -1) : 0)));
  }),
);
const CORNER_ORDER: ReadonlyArray<number> = [0, 1, 2, 0, 2, 3];
const AO: ReadonlyArray<number> = [1, 0.82, 0.68, 0.55];
/** 光の強さ → 明るさ (ゲームの設定「明るい」と同じ曲線) */
const BRIGHT = Array.from({ length: 16 }, (_, l) => {
  const f = l / 15;
  return Math.max(0.12, 1 - (1 - f / (4 - 3 * f)) ** 4);
});

/** 面の中の位置 → テクスチャの位置 (左上が 0,0) */
const faceUV = (f: number, x: number, y: number, z: number): [number, number] => {
  switch (f) {
    case 0: return [1 - z, 1 - y];
    case 1: return [z, 1 - y];
    case 2: return [x, z];
    case 3: return [x, 1 - z];
    case 4: return [x, 1 - y];
    default: return [1 - x, 1 - y];
  }
};

const SOLID = 1;
const GLASS = 2;
const FLUID = 3;
const SHAPE = 4;
const LEAVES = 6;

/** 世界を描くのに要るもの。人の動きは要らない */
export type WorldSource = Pick<Replay, "world" | "biome"> & {
  data: Pick<ReplayData, "size" | "palette" | "events" | "biome" | "atlas" | "maps" | "frames" | "paintings">;
};

type Painting = [x: number, y: number, z: number, side: number, w: number, h: number, u: number, v: number, tw: number, th: number];

interface Part {
  p: number[];
  c: number[];
  u: number[];
}
const part = (): Part => ({ p: [], c: [], u: [] });
const WHITE: ReadonlyArray<number> = [1, 1, 1];

/** 上か下に広い面がある形なら、その形を囲む箱。草や柵のように細いものは undefined */
export const boxOf = (q: ReadonlyArray<number>): ReadonlyArray<number> | undefined => {
  const box = [9, 9, 9, -9, -9, -9];
  let wide = false;
  for (let i = 0; i < q.length; i += 21) {
    const face = [9, 9, 9, -9, -9, -9];
    for (let c = 0; c < 4; c++) {
      for (let k = 0; k < 3; k++) {
        const v = q[i + 1 + c * 5 + k]!;
        face[k] = Math.min(face[k]!, v);
        face[k + 3] = Math.max(face[k + 3]!, v);
      }
    }
    if (face[4]! - face[1]! < 0.01 && (face[3]! - face[0]!) * (face[5]! - face[2]!) >= 0.4) wide = true;
    for (let k = 0; k < 3; k++) {
      box[k] = Math.min(box[k]!, face[k]!);
      box[k + 3] = Math.max(box[k + 3]!, face[k + 3]!);
    }
  }
  return wide ? box : undefined;
};

export class World {
  readonly group = new THREE.Group();
  readonly clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e9);
  readonly atlas = new THREE.Texture();
  readonly solid: THREE.MeshBasicMaterial;
  readonly glass: THREE.MeshBasicMaterial;
  readonly water: THREE.MeshBasicMaterial;
  mapMaterial?: THREE.MeshBasicMaterial;
  readonly #replay: WorldSource;
  readonly #cells: Uint16Array;
  readonly #kind: Uint8Array;
  readonly #wet: Uint8Array;
  /** ハーフブロックや階段など、広い面のある形がふさぐ範囲 [x0, y0, z0, x1, y1, z1] */
  readonly #boxes: ReadonlyArray<ReadonlyArray<number> | undefined>;
  readonly #light: Uint8Array;
  readonly #sections = new Map<number, ReadonlyArray<THREE.Mesh>>();
  /** 変化の前の種類 (巻き戻すため) */
  readonly #before: Uint16Array;
  #applied = 0;
  readonly NX: number;
  readonly NY: number;
  readonly NZ: number;

  constructor(replay: WorldSource) {
    this.#replay = replay;
    const { data } = replay;
    [this.NX, this.NY, this.NZ] = data.size;
    this.#cells = replay.world;
    const kinds = { f: SOLID, t: GLASS, w: FLUID, b: SHAPE, l: LEAVES };
    this.#kind = Uint8Array.from(data.palette, (p) => (p ? kinds[p.k] : 0));
    this.#wet = Uint8Array.from(data.palette, (p) => (p && !p.e && (p.k === "w" || p.wl) ? 1 : 0));
    this.#boxes = data.palette.map((p) => (p?.q ? boxOf(p.q) : undefined));
    this.#light = new Uint8Array(this.#cells.length);

    this.atlas.magFilter = THREE.NearestFilter;
    this.atlas.minFilter = THREE.NearestMipmapLinearFilter;
    const common = { vertexColors: true, map: this.atlas, clippingPlanes: [this.clip] };
    this.solid = new THREE.MeshBasicMaterial({ ...common, alphaTest: 0.5 });
    this.glass = new THREE.MeshBasicMaterial({ ...common, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.water = new THREE.MeshBasicMaterial({ ...common, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });

    const now = new Map<number, number>();
    this.#before = Uint16Array.from(data.events, ([, i, v]) => {
      const old = now.get(i) ?? this.#cells[i]!;
      now.set(i, v);
      return old;
    });
  }

  #index(x: number, y: number, z: number) {
    return (y * this.NZ + z) * this.NX + x;
  }
  /** 範囲の外は空、いちばん下より下はふさがっていることにする */
  #kindAt(x: number, y: number, z: number) {
    if (y < 0) return SOLID;
    if (x < 0 || z < 0 || x >= this.NX || y >= this.NY || z >= this.NZ) return 0;
    return this.#kind[this.#cells[this.#index(x, y, z)]!]!;
  }
  /** その場所のブロックの種類 (palette の番号) */
  at(x: number, y: number, z: number) {
    if (x < 0 || y < 0 || z < 0 || x >= this.NX || y >= this.NY || z >= this.NZ) return 0;
    return this.#cells[this.#index(x, y, z)]!;
  }
  /** leaves: 葉もふさがっていることにする (3人称のカメラは、ゲームと同じく葉で止まる) */
  isSolid(x: number, y: number, z: number, leaves = false) {
    const [bx, by, bz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const kind = this.#kindAt(bx, by, bz);
    if (kind !== SHAPE) return kind === SOLID || (leaves && kind === LEAVES);
    const box = this.#boxes[this.at(bx, by, bz)];
    if (!box) return false;
    const [u, v, w] = [x - bx, y - by, z - bz];
    return u > box[0]! && v > box[1]! && w > box[2]! && u < box[3]! && v < box[4]! && w < box[5]!;
  }

  // ---------- 光。空からの光と、光るブロックからの光が、1 ブロックごとに 1 ずつ弱まる
  #damp(i: number) {
    const v = this.#cells[i]!;
    return this.#kind[v] === LEAVES || this.#wet[v] ? 1 : 0;
  }
  #spread(light: Uint8Array, levels: ReadonlyArray<number[]>) {
    const { NX, NZ } = this;
    const layer = NX * NZ;
    const total = light.length;
    for (let level = 15; level >= 2; level--) {
      const queue = levels[level]!;
      for (let n = 0; n < queue.length; n++) {
        const i = queue[n]!;
        if (light[i] !== level) continue;
        const x = i % NX;
        const z = ((i / NX) | 0) % NZ;
        for (let d = 0; d < 6; d++) {
          let j: number;
          if (d === 0) { if (x === NX - 1) continue; j = i + 1; }
          else if (d === 1) { if (x === 0) continue; j = i - 1; }
          else if (d === 2) { if (z === NZ - 1) continue; j = i + NX; }
          else if (d === 3) { if (z === 0) continue; j = i - NX; }
          else if (d === 4) { j = i + layer; if (j >= total) continue; }
          else { j = i - layer; if (j < 0) continue; }
          if (light[j]! >= level - 1 || this.#kind[this.#cells[j]!] === SOLID) continue;
          const next = level - 1 - this.#damp(j);
          if (next > light[j]!) {
            light[j] = next;
            levels[next]!.push(j);
          }
        }
      }
    }
  }
  computeLight() {
    const { NX, NY, NZ } = this;
    const layer = NX * NZ;
    const sky = this.#light;
    const levels = Array.from({ length: 16 }, (): number[] => []);
    for (let c = 0; c < layer; c++) {
      let level = 15;
      for (let i = (NY - 1) * layer + c; i >= 0 && level > 0; i -= layer) {
        if (this.#kind[this.#cells[i]!] === SOLID) break;
        level -= this.#damp(i);
        sky[i] = level;
      }
    }
    // 隣が自分より暗いところからだけ広げればよい
    for (let i = 0; i < sky.length; i++) {
      const l = sky[i]!;
      if (l < 2) continue;
      const x = i % NX;
      const z = ((i / NX) | 0) % NZ;
      if ((x > 0 && sky[i - 1]! < l - 1) || (x < NX - 1 && sky[i + 1]! < l - 1) || (z > 0 && sky[i - NX]! < l - 1) || (z < NZ - 1 && sky[i + NX]! < l - 1)) levels[l]!.push(i);
    }
    this.#spread(sky, levels);
    const lamps = Array.from({ length: 16 }, (): number[] => []);
    const strength = Uint8Array.from(this.#replay.data.palette, (p) => p?.lv ?? 0);
    for (let i = 0; i < sky.length; i++) {
      const l = strength[this.#cells[i]!]!;
      if (l > sky[i]!) {
        sky[i] = l;
        lamps[l]!.push(i);
      }
    }
    this.#spread(sky, lamps);
  }
  /** ブロックが変わったところの光を、まわりから取り直す (明るくなるほうだけ) */
  #relight(i: number) {
    const v = this.#cells[i]!;
    if (this.#kind[v] === SOLID) return;
    const { NX, NZ } = this;
    const layer = NX * NZ;
    let l = this.#replay.data.palette[v]?.lv ?? 0;
    const x = i % NX;
    const z = ((i / NX) | 0) % NZ;
    if (x > 0) l = Math.max(l, this.#light[i - 1]! - 1);
    if (x < NX - 1) l = Math.max(l, this.#light[i + 1]! - 1);
    if (z > 0) l = Math.max(l, this.#light[i - NX]! - 1);
    if (z < NZ - 1) l = Math.max(l, this.#light[i + NX]! - 1);
    if (i >= layer) l = Math.max(l, this.#light[i - layer]! - 1);
    if (i + layer < this.#light.length) l = Math.max(l, this.#light[i + layer]! - (this.#light[i + layer] === 15 ? 0 : 1));
    else l = 15;
    if (l <= this.#light[i]!) return;
    this.#light[i] = l;
    const levels = Array.from({ length: 16 }, (): number[] => []);
    levels[l]!.push(i);
    this.#spread(this.#light, levels);
  }
  #lightAt(x: number, y: number, z: number) {
    if (y >= this.NY) return 15;
    // 切り取った端の断面は、明るくしておく
    if (x < 0 || z < 0 || x >= this.NX || z >= this.NZ) return 12;
    return y < 0 ? 0 : this.#light[this.#index(x, y, z)]!;
  }
  /** 面の 4 つの角の明るさ */
  #cornerLight(x: number, y: number, z: number, f: number, out: number[]) {
    const [dx, dy, dz] = FACES[f]!.d;
    const [X, Y, Z] = [x + dx, y + dy, z + dz];
    const base = this.#lightAt(X, Y, Z);
    for (let k = 0; k < 4; k++) {
      const [a, b] = CORNERS[f]![k]!;
      const [ax, ay, az] = [X + a[0]!, Y + a[1]!, Z + a[2]!];
      const [bx, by, bz] = [X + b[0]!, Y + b[1]!, Z + b[2]!];
      const [cx, cy, cz] = [ax + b[0]!, ay + b[1]!, az + b[2]!];
      const s1 = this.#kindAt(ax, ay, az) === SOLID;
      const s2 = this.#kindAt(bx, by, bz) === SOLID;
      const s3 = (s1 && s2) || this.#kindAt(cx, cy, cz) === SOLID;
      let sum = base;
      let n = 1;
      if (!s1) { sum += this.#lightAt(ax, ay, az); n++; }
      if (!s2) { sum += this.#lightAt(bx, by, bz); n++; }
      if (!s3) { sum += this.#lightAt(cx, cy, cz); n++; }
      const l = sum / n;
      const low = Math.floor(l);
      const bright = BRIGHT[low]! + (BRIGHT[Math.min(15, low + 1)]! - BRIGHT[low]!) * (l - low);
      out[k] = bright * AO[s1 && s2 ? 3 : Number(s1) + Number(s2) + Number(s3)]!;
    }
  }

  // ---------- 色とテクスチャ
  #biome(x: number, y: number, z: number) {
    const [dx, dz, dy] = this.#replay.data.biome.dims;
    return this.#replay.biome[(Math.min(dy - 1, y >> 2) * dz + Math.min(dz - 1, z >> 2)) * dx + Math.min(dx - 1, x >> 2)] ?? 0;
  }
  #tint(t: number | ReadonlyArray<number>, x: number, y: number, z: number): ReadonlyArray<number> {
    if (t === 0) return WHITE;
    const c = typeof t === "number" ? this.#replay.data.biome.tint[this.#biome(x, y, z)]![t - 1]! : t;
    return [c[0]! / 255, c[1]! / 255, c[2]! / 255];
  }
  tileUV(tile: number, u: number, v: number): [number, number] {
    const { cell, pad, per } = this.#replay.data.atlas;
    return this.pixelUV((tile % per) * cell + pad + u * 16, Math.floor(tile / per) * cell + pad + v * 16);
  }
  /** まとめた画像の中のピクセルの位置 → UV */
  pixelUV(x: number, y: number): [number, number] {
    const { w, h } = this.#replay.data.atlas;
    return [x / w, 1 - y / h];
  }

  /** 1 ブロックの立方体。角が原点になる */
  cube(tiles: ReadonlyArray<number>): THREE.BufferGeometry {
    const [p, c, u]: [number[], number[], number[]] = [[], [], []];
    for (const [f, { c: corners, s }] of FACES.entries()) {
      for (const k of CORNER_ORDER) {
        const [x, y, z] = corners[k]!;
        p.push(x, y, z);
        c.push(s, s, s);
        u.push(...this.tileUV(tiles[f]!, ...faceUV(f, x, y, z)));
      }
    }
    return geometry(p, c, u);
  }

  // ---------- メッシュ
  #mesh(sx: number, sy: number, sz: number) {
    const { NX, NY, NZ } = this;
    const { palette, atlas } = this.#replay.data;
    const out = { solid: part(), glass: part(), water: part() };
    const corner = [1, 1, 1, 1];
    const face = (to: Part, x: number, y: number, z: number, f: number, top: number, tile: number, color: ReadonlyArray<number>, lit: boolean) => {
      const { c, s } = FACES[f]!;
      if (lit) corner.fill(1);
      else this.#cornerLight(x, y, z, f, corner);
      for (const k of CORNER_ORDER) {
        const [lx, cy, lz] = c[k]!;
        const ly = cy * top;
        const m = corner[k]! * (lit ? 1 : s);
        to.p.push(x + lx, y + ly, z + lz);
        to.c.push(color[0]! * m, color[1]! * m, color[2]! * m);
        const [u, v] = faceUV(f, lx, ly, lz);
        const [U, V] = this.tileUV(tile, u, v);
        to.u.push(U, V);
      }
    };
    const fluid = (x: number, y: number, z: number, height: number, tile: number, color: ReadonlyArray<number>, hot: boolean) => {
      const same = (v: number) => (hot ? this.#kind[v] === FLUID && !this.#wet[v] : this.#wet[v] === 1);
      const top = same(this.at(x, y + 1, z)) ? 1 : height;
      for (let f = 0; f < 6; f++) {
        const [dx, dy, dz] = FACES[f]!.d;
        const kind = this.#kindAt(x + dx, y + dy, z + dz);
        if (same(this.at(x + dx, y + dy, z + dz)) || (kind === SOLID && !(f === 2 && top < 1))) continue;
        face(hot ? out.solid : out.water, x, y, z, f, top, tile, color, hot);
      }
    };
    for (let y = sy * 16; y < Math.min(NY, sy * 16 + 16); y++) {
      for (let z = sz * 16; z < Math.min(NZ, sz * 16 + 16); z++) {
        for (let x = sx * 16; x < Math.min(NX, sx * 16 + 16); x++) {
          const v = this.#cells[this.#index(x, y, z)]!;
          if (v === 0) continue;
          const kind = this.#kind[v]!;
          const p = palette[v]!;
          if (kind === FLUID) {
            fluid(x, y, z, p.h ?? 0.89, p.tx![0]!, p.e ? WHITE : this.#tint(3, x, y, z), !!p.e);
          } else if (kind === SHAPE) {
            const to = p.a ? out.glass : out.solid;
            const light = p.e ? 1 : BRIGHT[Math.max(this.#lightAt(x, y, z), this.#lightAt(x, y + 1, z))]!;
            const q = p.q!;
            for (let i = 0, n = 0; i < q.length; i += 21, n++) {
              const cull = p.qc?.[n] ?? -1;
              if (cull >= 0) {
                const [dx, dy, dz] = FACES[cull]!.d;
                if (this.#kindAt(x + dx, y + dy, z + dz) === SOLID || (p.a && this.at(x + dx, y + dy, z + dz) === v)) continue;
              }
              const color = this.#tint(p.qt?.[n] ?? 0, x, y, z);
              const m = p.e ? 1 : FACES[q[i]!]!.s * light;
              for (const k of CORNER_ORDER) {
                const o = i + 1 + k * 5;
                to.p.push(x + q[o]!, y + q[o + 1]!, z + q[o + 2]!);
                to.c.push(color[0]! * m, color[1]! * m, color[2]! * m);
                to.u.push(q[o + 3]! / atlas.w, 1 - q[o + 4]! / atlas.h);
              }
            }
          } else {
            const to = kind === GLASS ? out.glass : out.solid;
            for (let f = 0; f < 6; f++) {
              const [dx, dy, dz] = FACES[f]!.d;
              if (this.#kindAt(x + dx, y + dy, z + dz) === SOLID) continue;
              if (kind === GLASS && this.at(x + dx, y + dy, z + dz) === v) continue;
              const tile = p.tx![f]!;
              const tint = p.tm?.[f] ?? 0;
              face(to, x, y, z, f, 1, tile < 0 ? atlas.gside[this.#biome(x, y, z)]! : tile, this.#tint(tint === 4 ? p.tf! : tint, x, y, z), !!p.e);
            }
          }
          if (p.wl) fluid(x, y, z, 0.89, this.#waterTile(), this.#tint(3, x, y, z), false);
        }
      }
    }
    return out;
  }
  #waterTileCache?: number;
  #waterTile() {
    return (this.#waterTileCache ??= this.#replay.data.palette.find((p) => p?.k === "w" && !p.e)?.tx?.[0] ?? this.#replay.data.atlas.white);
  }

  #section(key: number) {
    const [w, d] = [Math.ceil(this.NX / 16), Math.ceil(this.NZ / 16)];
    const sx = key % w;
    const sz = Math.floor(key / w) % d;
    const sy = Math.floor(key / (w * d));
    for (const m of this.#sections.get(key) ?? []) {
      this.group.remove(m);
      m.geometry.dispose();
    }
    const o = this.#mesh(sx, sy, sz);
    const meshes: THREE.Mesh[] = [];
    for (const [p, material, order] of [[o.solid, this.solid, 0], [o.water, this.water, 1], [o.glass, this.glass, 2]] as const) {
      if (p.p.length === 0) continue;
      const m = new THREE.Mesh(geometry(p.p, p.c, p.u), material);
      m.renderOrder = order;
      m.matrixAutoUpdate = false;
      this.group.add(m);
      meshes.push(m);
    }
    this.#sections.set(key, meshes);
  }

  /** 近いところから順に、画面を止めないように少しずつ作る */
  async build(center: THREE.Vector3, progress: (ratio: number) => void) {
    const [w, d, h] = [Math.ceil(this.NX / 16), Math.ceil(this.NZ / 16), Math.ceil(this.NY / 16)];
    const distance = (key: number) =>
      Math.hypot((key % w) * 16 + 8 - center.x, Math.floor(key / (w * d)) * 16 + 8 - center.y, (Math.floor(key / w) % d) * 16 + 8 - center.z);
    const keys = Array.from({ length: w * d * h }, (_, i) => i).sort((a, b) => distance(a) - distance(b));
    let until = performance.now() + 24;
    for (const [n, key] of keys.entries()) {
      if (!this.#sections.has(key)) this.#section(key);
      if (performance.now() < until) continue;
      progress(n / keys.length);
      await new Promise((r) => setTimeout(r, 0));
      until = performance.now() + 24;
    }
  }

  /** ブロックの変化を、その時刻のところまで進めるか戻す */
  sync(tick: number) {
    const { events } = this.#replay.data;
    if ((events[this.#applied]?.[0] ?? Infinity) > tick && (events[this.#applied - 1]?.[0] ?? -1) <= tick) return;
    const [w, d] = [Math.ceil(this.NX / 16), Math.ceil(this.NZ / 16)];
    const cells = new Map<number, number>();
    while (this.#applied < events.length && events[this.#applied]![0] <= tick) {
      const [, i, v] = events[this.#applied++]!;
      cells.set(i, v);
    }
    while (this.#applied > 0 && events[this.#applied - 1]![0] > tick) {
      const [, i] = events[--this.#applied]!;
      cells.set(i, this.#before[this.#applied]!);
    }
    const dirty = new Set<number>();
    for (const [i, v] of cells) {
      if (this.#cells[i] === v) continue;
      this.#cells[i] = v;
      this.#relight(i);
      const x = i % this.NX;
      const z = Math.floor(i / this.NX) % this.NZ;
      const y = Math.floor(i / (this.NX * this.NZ));
      for (const [dx, dy, dz] of [[0, 0, 0], ...FACES.map((f) => f.d)] as const) {
        const [X, Y, Z] = [x + dx, y + dy, z + dz];
        if (X >= 0 && Y >= 0 && Z >= 0 && X < this.NX && Y < this.NY && Z < this.NZ) dirty.add(((Y >> 4) * d + (Z >> 4)) * w + (X >> 4));
      }
    }
    // まだ作っていないところは、あとで今の様子で作られる
    for (const key of dirty) if (this.#sections.has(key)) this.#section(key);
  }

  /** 額縁と、その中の地図やアイテムの絵 */
  addFrames(maps?: THREE.Texture) {
    const { maps: m, frames, atlas } = this.#replay.data;
    const add = (q: ReadonlyArray<number>, w: number, h: number, material: THREE.Material) => {
      const [p, c, u]: [number[], number[], number[]] = [[], [], []];
      for (let i = 0; i < q.length; i += 21) {
        const s = q[i]!;
        for (const k of CORNER_ORDER) {
          const o = i + 1 + k * 5;
          p.push(q[o]!, q[o + 1]!, q[o + 2]!);
          c.push(s, s, s);
          u.push(q[o + 3]! / w, 1 - q[o + 4]! / h);
        }
      }
      this.group.add(new THREE.Mesh(geometry(p, c, u), material));
    };
    const common = { vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, clippingPlanes: [this.clip] };
    if (m && maps) add(m.q, m.w, m.h, (this.mapMaterial = new THREE.MeshBasicMaterial({ ...common, map: maps })));
    if (frames) add(frames, atlas.w, atlas.h, new THREE.MeshBasicMaterial({ ...common, map: this.atlas }));
  }

  /** 絵画。ゲームと同じで、厚さは 1/16、明るさはブロックごと */
  addPaintings() {
    const { paintings, atlas } = this.#replay.data;
    if (!paintings) return;
    const [p, c, u]: [number[], number[], number[]] = [[], [], []];
    const [bu, bv] = paintings.back;
    for (const [x, y, z, side, w, h, tu, tv, tw, th] of paintings.list) {
      const n = [[0, -1], [0, 1], [-1, 0], [1, 0]][side - 2]!;
      const [rx, rz] = [n[1]!, -n[0]!];
      // 幅や高さが偶数のときは、右と上に半ブロックずれる
      const [left, bottom] = [-Math.floor((w - 1) / 2) - 0.5, -Math.floor((h - 1) / 2) - 0.5];
      /** 絵の右へ r、上へ q、壁から d の位置 */
      const at = (r: number, q: number, d: number) => [x + 0.5 + rx * r + n[0]! * (d - 0.5), y + 0.5 + q, z + 0.5 + rz * r + n[1]! * (d - 0.5)];
      /** 角は左上・左下・右下・右上の順。uv は左上と右下 */
      const quad = (corners: ReadonlyArray<ReadonlyArray<number>>, [u0, v0, u1, v1]: ReadonlyArray<number>, light: number) => {
        const uv = [[u0!, v0!], [u0!, v1!], [u1!, v1!], [u1!, v0!]];
        for (const k of CORNER_ORDER) {
          p.push(...corners[k]!);
          c.push(light, light, light);
          u.push(uv[k]![0]! / atlas.w, 1 - uv[k]![1]! / atlas.h);
        }
      };
      for (let i = 0; i < w; i++) {
        for (let j = 0; j < h; j++) {
          const [r0, r1, q0, q1] = [left + i, left + i + 1, bottom + j, bottom + j + 1];
          const light = BRIGHT[this.#lightAt(x + rx * Math.round(r0 + 0.5), y + Math.round(q0 + 0.5), z + rz * Math.round(r0 + 0.5))]!;
          const front = light * (n[1] ? 0.8 : 0.6);
          const D = 1 / 16;
          quad([at(r0, q1, D), at(r0, q0, D), at(r1, q0, D), at(r1, q1, D)], [tu + (tw * i) / w, tv + (th * (h - 1 - j)) / h, tu + (tw * (i + 1)) / w, tv + (th * (h - j)) / h], front);
          quad([at(r1, q1, 0.002), at(r1, q0, 0.002), at(r0, q0, 0.002), at(r0, q1, 0.002)], [bu, bv, bu + 16, bv + 16], front);
          if (i === 0) quad([at(r0, q1, 0), at(r0, q0, 0), at(r0, q0, D), at(r0, q1, D)], [bu, bv, bu + 1, bv + 16], light * (n[1] ? 0.6 : 0.8));
          if (i === w - 1) quad([at(r1, q1, D), at(r1, q0, D), at(r1, q0, 0), at(r1, q1, 0)], [bu + 15, bv, bu + 16, bv + 16], light * (n[1] ? 0.6 : 0.8));
          if (j === 0) quad([at(r0, q0, D), at(r0, q0, 0), at(r1, q0, 0), at(r1, q0, D)], [bu, bv + 15, bu + 16, bv + 16], light * 0.5);
          if (j === h - 1) quad([at(r0, q1, 0), at(r0, q1, D), at(r1, q1, D), at(r1, q1, 0)], [bu, bv, bu + 16, bv + 1], light);
        }
      }
    }
    this.group.add(new THREE.Mesh(geometry(p, c, u), this.solid));
  }
}

const geometry = (p: ReadonlyArray<number>, c: ReadonlyArray<number>, u: ReadonlyArray<number>) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2));
  g.computeBoundingSphere();
  return g;
};
