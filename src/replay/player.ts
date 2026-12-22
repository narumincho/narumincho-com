// 参加者の体 (Minecraft のモデルにスキンを貼ったもの) と、アイテム
import * as THREE from "three";
import type { Item, ReplayData, Track } from "./data.ts";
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
}

const boxGeometry = (W: number, H: number, u: number, v: number, w: number, h: number, d: number, grow: number, mirror: boolean) => {
  const [x, y, z] = [(w / 2 + grow) * PX, (h / 2 + grow) * PX, (d / 2 + grow) * PX];
  // 画像の左上・右上・右下・左下の順の角。顔は +z を向き、右手は -x
  const faces: [number[][], number, number, number, number][] = [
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
  const fill = (style: string, ...rects: [number, number, number, number][]) => {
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

const label = (text: string, back = "rgba(10,14,24,.72)") => {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  const font = '700 44px "Hiragino Sans", "Noto Sans JP", sans-serif';
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 28;
  c.height = 66;
  g.font = font;
  g.fillStyle = back;
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 14);
  g.fill();
  g.fillStyle = "#fff";
  g.textBaseline = "middle";
  g.fillText(text, 14, c.height / 2 + 2);
  const map = new THREE.CanvasTexture(c);
  map.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
  s.scale.set((c.width / c.height) * 0.42, 0.42, 1);
  s.center.set(0.5, 0);
  s.renderOrder = 10;
  return s;
};

const SHADES = [0.8, 0.8, 1, 0.55, 0.66, 0.66];
const shaded = (w: number, h: number, d: number, color: string) => {
  const g = new THREE.BoxGeometry(w * PX, h * PX, d * PX).toNonIndexed();
  const c = new THREE.Color(color);
  g.setAttribute("color", new THREE.Float32BufferAttribute(SHADES.flatMap((s) => Array.from({ length: 6 }, () => [c.r * s, c.g * s, c.b * s]).flat()), 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
};

export const itemName = (it: Item) => (it.l ? `${it.l} (${it.n})` : it.n);

export class Items {
  readonly #world: World;
  readonly #base: string;
  constructor(world: World, base: string) {
    this.#world = world;
    this.#base = base;
  }
  /** ブロックは立方体、ほかは 1 枚の絵 */
  model(it: Item, size: number): THREE.Object3D {
    if (it.tb) {
      const g = new THREE.BoxGeometry(size, size, size).toNonIndexed();
      const uv = g.getAttribute("uv");
      const color: number[] = [];
      for (let f = 0; f < 6; f++) {
        const tint = it.tm?.[f];
        const c = Array.isArray(tint) ? tint.map((v) => v / 255) : [1, 1, 1];
        for (let i = f * 6; i < f * 6 + 6; i++) {
          uv.setXY(i, ...this.#world.tileUV(it.tb[f]!, uv.getX(i), 1 - uv.getY(i)));
          color.push(...c.map((v) => v * SHADES[f]!));
        }
      }
      g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, map: this.#world.atlas, alphaTest: 0.1 }));
    }
    if (it.ti === undefined) return shaded((size / PX) * 0.8, (size / PX) * 0.8, (size / PX) * 0.8, "#c9b28f");
    const g = new THREE.PlaneGeometry(size * 1.6, size * 1.6);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ...this.#world.tileUV(it.ti, uv.getX(i), 1 - uv.getY(i)));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.#world.atlas, alphaTest: 0.5, side: THREE.DoubleSide }));
  }
  /** 頭にかぶったもの。原点は首 */
  hat(it: Item): THREE.Object3D {
    const g = new THREE.Group();
    const put = (m: THREE.Object3D, x: number, y: number, z: number) => {
      m.position.set(x * PX, y * PX, z * PX);
      g.add(m);
    };
    if (it.k === "lamp") {
      // パトランプ (リソースパックの見た目は録画に無いので、似た形を作る)
      put(shaded(8, 1.6, 8, "#2b2b33"), 0, 8.8, 0);
      put(shaded(5.6, 5, 5.6, "#ff2a2a"), 0, 12, 0);
      put(shaded(6.4, 0.8, 6.4, "#ff8a7a"), 0, 13.2, 0);
    } else if (it.k === "helmet") {
      const c = it.c ?? "#bbb";
      put(shaded(9.2, 0.6, 9.2, c), 0, 8.7, 0);
      put(shaded(0.6, 5, 9.2, c), -4.6, 6.5, 0);
      put(shaded(0.6, 5, 9.2, c), 4.6, 6.5, 0);
      put(shaded(9.2, 5, 0.6, c), 0, 6.5, -4.6);
      put(shaded(9.2, 1.2, 0.6, c), 0, 8.1, 4.6);
    } else if (it.k === "glasses") {
      for (const x of [-2, 2]) put(shaded(3, 2, 0.6, "#1b1b22"), x, 3.6, 4.4);
      put(shaded(1.2, 0.5, 0.6, "#1b1b22"), 0, 4.1, 4.4);
    } else if (it.k === "head" && it.skin) {
      void loadImage(`${this.#base}skins/${it.skin}`).then((img) => {
        const map = pixelTexture(img);
        const h = img.height;
        put(new THREE.Mesh(boxGeometry(64, h, 0, 0, 8, 8, 8, 0.7, false), new THREE.MeshBasicMaterial({ map })), 0, 4, 0);
        put(new THREE.Mesh(boxGeometry(64, h, 32, 0, 8, 8, 8, 1, false), new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 })), 0, 4, 0);
      });
    } else put(this.model(it, 10 * PX), 0, it.tb ? 4 : 10, 0);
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
  readonly #tag: THREE.Sprite;
  readonly #oniTag: THREE.Sprite;
  #model = new THREE.Group();
  #parts!: Record<"head" | "body" | "armR" | "armL" | "legR" | "legL", THREE.Group>;
  #hat = -1;
  #hatModel?: THREE.Object3D;
  // 歩き方 (tick ごと): 手足の振りの位置と大きさ、体の向き
  readonly #swing: Float32Array;
  readonly #amount: Float32Array;
  readonly #body: Float32Array;

  constructor(data: ReplayData, index: number, track: Track, items: Items, base: string) {
    this.info = data.players[index]!;
    this.#data = data;
    this.#track = track;
    this.#last = data.ticks;
    this.#items = items;
    this.#tag = label(this.info.name);
    this.#oniTag = label(`鬼  ${this.info.name}`, "#d3202f");
    this.root.add(this.#tag, this.#oniTag, this.#model);
    let hue = 0;
    for (const ch of this.info.name) hue = (hue * 31 + ch.charCodeAt(0)) >>> 0;
    this.#build(plainSkin(`hsl(${hue % 360}, 75%, 55%)`));
    if (this.info.skin) void loadImage(`${base}skins/${this.info.skin}`).then((img) => this.#build(img), () => {});

    // ゲームと同じように、歩いた長さで手足を振り、体は進む向きへ回る (頭は体から 50 度まで)
    const n = this.#last + 1;
    this.#swing = new Float32Array(n);
    this.#amount = new Float32Array(n);
    this.#body = new Float32Array(n);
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
    }
  }

  #build(img: HTMLImageElement | HTMLCanvasElement) {
    const legacy = img.height === 32;
    const map = pixelTexture(img);
    const base = new THREE.MeshBasicMaterial({ map });
    const over = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
    const arm = this.info.slim && !legacy ? 3 : 4;
    const model = new THREE.Group();
    type Box = [THREE.Material, number, number, number, number, number, number, boolean?];
    const part = (x: number, y: number, pivot: number, inner: Box, outer?: Box) => {
      const g = new THREE.Group();
      g.position.set(x * PX, y * PX, 0);
      for (const b of [inner, legacy && inner[3] !== 8 ? undefined : outer]) {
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
      head: part(0, 24, 4, [base, 0, 0, 8, 8, 8, 0], [over, 32, 0, 8, 8, 8, 0.5]),
      body: part(0, 24, -6, [base, 16, 16, 8, 12, 4, 0], legacy ? undefined : [over, 16, 32, 8, 12, 4, 0.25]),
      armR: part(-(4 + arm / 2), 22, -4, [base, 40, 16, arm, 12, 4, 0], [over, 40, 32, arm, 12, 4, 0.25]),
      armL: part(4 + arm / 2, 22, -4, legacy ? [base, 40, 16, 4, 12, 4, 0, true] : [base, 32, 48, arm, 12, 4, 0], [over, 48, 48, arm, 12, 4, 0.25]),
      legR: part(-2, 12, -6, [base, 0, 16, 4, 12, 4, 0], [over, 0, 32, 4, 12, 4, 0.25]),
      legL: part(2, 12, -6, legacy ? [base, 0, 16, 4, 12, 4, 0, true] : [base, 16, 48, 4, 12, 4, 0], [over, 0, 48, 4, 12, 4, 0.25]),
    };
    if (legacy) this.#parts.head.add(new THREE.Mesh(boxGeometry(64, 32, 32, 0, 8, 8, 8, 0.5, false).translate(0, 4 * PX, 0), over));
    this.root.remove(this.#model);
    this.#model = model;
    this.root.add(model);
    if (this.#hatModel) this.#parts.head.add(this.#hatModel);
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
      on: (flags & 1) !== 0, crouch: (flags & 2) !== 0, lying: (flags & 4) !== 0, sitting: (flags & 8) !== 0,
    };
  }
  isOni(t: number) {
    return this.info.oni.some(([a, b]) => t >= a && t < b);
  }
  hatAt(t: number) {
    let k = -1;
    for (const [at, v] of this.info.head) {
      if (at > t) break;
      k = v;
    }
    return k;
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
    armR.rotation.x = -c;
    armL.rotation.x = c;
    legR.rotation.y = legL.rotation.y = 0;
    head.rotation.order = "YXZ";
    head.rotation.x = s.pitch * RAD;
    head.rotation.y = -wrap(s.yaw - body) * RAD;
    const crouch = s.crouch && !s.sitting && !s.lying;
    chest.rotation.x = crouch ? 0.5 : 0;
    chest.position.y = (crouch ? 20.8 : 24) * PX;
    head.position.y = (crouch ? 19.8 : 24) * PX;
    armR.position.y = armL.position.y = (crouch ? 18.8 : 22) * PX;
    if (crouch) {
      armR.rotation.x += 0.4;
      armL.rotation.x += 0.4;
    }
    legR.position.z = legL.position.z = crouch ? -4 * PX : 0;
    if (s.sitting) {
      legR.rotation.x = legL.rotation.x = -1.41;
      legR.rotation.y = -0.31;
      legL.rotation.y = 0.31;
      armR.rotation.x = armL.rotation.x = -0.63;
    }
    // はう・寝る・泳ぐは、うつぶせに倒す
    this.#model.rotation.x = s.lying ? Math.PI / 2 : 0;
    this.#model.position.set(0, s.lying ? 0.2 : crouch ? -0.125 : 0, s.lying ? -0.9 : 0);
    if (s.lying) head.rotation.x -= 1.2;
    this.root.position.set(s.x, s.y, s.z);
    this.root.rotation.y = -body * RAD;

    const hat = this.hatAt(t);
    if (hat !== this.#hat) {
      this.#hatModel?.removeFromParent();
      this.#hatModel = hat >= 0 ? this.#items.hat(this.#data.items[hat]!) : undefined;
      if (this.#hatModel) head.add(this.#hatModel);
      this.#hat = hat;
    }
    const oni = this.isOni(t);
    this.#tag.visible = !oni;
    this.#oniTag.visible = oni;
    for (const tag of [this.#tag, this.#oniTag]) {
      tag.position.y = s.lying ? 0.8 : 2.1;
      tag.scale.set((tag.scale.x / tag.scale.y) * 0.42 * labelSize, 0.42 * labelSize, 1);
    }
    this.#tag.material.depthTest = this.#oniTag.material.depthTest = !labelsBehindWalls;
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
