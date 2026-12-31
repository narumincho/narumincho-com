// 打ち上げ花火。録画には、開いた時刻と場所と種類だけがあり、火の粉はゲームと同じ式で散らす。
// 火の粉の位置は時刻だけから決まるので、巻き戻しても、止めても、同じ形になる。
// 式は Minecraft 1.21.1 の FireworkParticles と SimpleAnimatedParticle と同じ
import * as THREE from "three";
import { map2, map3 } from "../lib/tuple.ts";
import type { ReplayData } from "./data.ts";

/** 火の粉が消えるまでの、いちばん長い時間 [tick] */
const LIFE = 60;
/** 尾の火の粉を残す間隔 [tick]。ゲームでは 2。スマホでは重いので半分にする */
const TAIL = globalThis.matchMedia?.("(pointer: coarse)").matches ? 4 : 2;
/** 粒の種類。火の粉と、開いたときの光 */
const SPARK = 0;
const FLASH = 1;

/** 形ごとの、とがったところの並び。左右対称 */
const STAR: ReadonlyArray<ReadonlyArray<number>> = [[0, 1], [0.3455, 0.309], [0.9511, 0.309], [0.3795918367346939, -0.12653061224489795], [0.6122448979591837, -0.8040816326530612], [0, -0.35918367346938773]];
const CREEPER: ReadonlyArray<ReadonlyArray<number>> = [[0, 0.2], [0.2, 0.2], [0.2, 0.6], [0.6, 0.6], [0.6, 0.2], [0.2, 0.2], [0.2, 0], [0.4, 0], [0.4, -0.6], [0.2, -0.6], [0.2, -0.4], [0, -0.4]];

const randomOf = (seed: number) => {
  let s = (seed * 48271 + 11) % 2147483647 || 1;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  next();
  return { next, gauss: () => Math.sqrt(-2 * Math.log(next())) * Math.cos(Math.PI * 2 * next()) };
};
type Random = ReturnType<typeof randomOf>;
type Velocity = [number, number, number];

/** 星 1 つが散るときの、火の粉の速さの並び */
export const burstOf = (shape: number, { next, gauss }: Random): ReadonlyArray<Velocity> => {
  const out: Velocity[] = [];
  if (shape === 0 || shape === 1) {
    const [speed, n] = shape ? [0.5, 4] : [0.25, 2];
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
      // 立方体の表面だけ
      if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== n) continue;
      const v = map3([j, i, k], (a) => a + (next() - next()) * 0.5);
      const slow = Math.hypot(...v) / speed + gauss() * 0.05;
      out.push(map3(v, (a) => a / slow));
    }
  } else if (shape === 2 || shape === 3) {
    const points = shape === 2 ? STAR : CREEPER;
    const from = next() * Math.PI;
    const step = shape === 2 ? 0.34 : 0.034;
    out.push([points[0]![0]! * 0.5, points[0]![1]! * 0.5, 0]);
    for (let turn = 0; turn < 3; turn++) {
      const a = from + turn * Math.PI * step;
      for (let i = 1; i < points.length; i++) for (let f = 0.25; f <= 1; f += 0.25) {
        const [x, y] = map2([0, 1], (k) => (points[i - 1]![k]! + (points[i]![k]! - points[i - 1]![k]!) * f) * 0.5);
        for (const side of [-1, 1]) out.push([x * Math.cos(a) * side, y, x * Math.sin(a) * side]);
      }
    }
  } else {
    const [dx, dz] = [gauss() * 0.05, gauss() * 0.05];
    for (let i = 0; i < 70; i++) out.push([gauss() * 0.15 + dx, next() * 0.5, gauss() * 0.15 + dz]);
  }
  return out;
};

const VERTEX = `
  attribute vec3 speed;
  attribute vec4 life; // 出た時刻, 寿命, 大きさ, はじめの年齢
  attribute vec3 kind; // 種類, 点滅, 尾になる前にたった時間
  attribute vec3 tint;
  attribute vec4 fade; // 変わったあとの色と、変わるか
  uniform float now;
  uniform float height;
  varying vec4 shade;
  varying float frame;
  // n tick のあいだに進む量。空気で遅くなり、少しずつ落ちる
  vec3 travel(vec3 v, float n) {
    float slow = pow(0.91, n);
    float fall = -0.0404444;
    return vec3(v.xz * (1.0 - slow) / 0.09, n * (fall - 0.004) + (v.y - fall) * (1.0 - slow) / 0.09).xzy;
  }
  void main() {
    float since = now - life.x;
    float age = since + life.w;
    bool shown = since >= 0.0 && age < life.y;
    float size = life.z;
    float alpha = 1.0;
    vec3 color = tint;
    vec3 at = position;
    if (kind.x < 0.5) {
      // 尾は、火の粉が通ったところに残る
      at += travel(speed, kind.z > 0.0 ? kind.z : since) + (kind.z > 0.0 ? travel(vec3(0.0), since) : vec3(0.0));
      float past = age - life.y * 0.5;
      if (past > 0.0) {
        alpha = 1.0 - past / life.y;
        if (fade.a > 0.5) color = mix(fade.rgb, tint, pow(0.8, past));
      }
      if (kind.y > 0.5 && age >= life.y / 3.0 && mod(floor((age + life.y) / 3.0), 2.0) > 0.5) shown = false;
    } else {
      size = 7.1 * sin(max(0.0, age) * 0.7853982);
      alpha = 0.6 - age * 0.125;
    }
    frame = kind.x < 0.5 ? floor(clamp(age / life.y, 0.0, 0.99) * 8.0) : 8.0;
    shade = vec4(color, alpha);
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    gl_Position = shown ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
    // 遠くでも、1 画素より小さくなって消えないようにする
    gl_PointSize = shown ? max(1.5, size * projectionMatrix[1][1] * height / gl_Position.w) : 0.0;
  }`;
/** 絵 (public/replay/sky.png) の、火の粉 8 コマと、開いたときの光 */
const FRAGMENT = `
  uniform sampler2D sheet;
  varying vec4 shade;
  varying float frame;
  void main() {
    vec2 corner = frame > 7.5 ? vec2(32.0, 64.0) : vec2(frame * 8.0, 96.0);
    float size = frame > 7.5 ? 32.0 : 8.0;
    vec2 at = (corner + clamp(gl_PointCoord, 0.01, 0.99) * size) / 128.0;
    vec4 c = texture2D(sheet, vec2(at.x, 1.0 - at.y)) * shade;
    if (c.a < 0.02) discard;
    gl_FragColor = c;
  }`;

interface Shell {
  from: number;
  to: number;
  make: () => THREE.Points;
  points?: THREE.Points;
}

export class Fireworks {
  readonly group = new THREE.Group();
  readonly #material: THREE.ShaderMaterial;
  readonly #shells: ReadonlyArray<Shell>;
  #lit: ReadonlySet<Shell> = new Set<Shell>()
  /** 前に調べた時刻 (整数)。同じなら、出ている花火は変わらない */
  #tick = -1;

  constructor(data: ReplayData["fireworks"], sheet: THREE.Texture) {
    this.#material = new THREE.ShaderMaterial({
      uniforms: { now: { value: 0 }, height: { value: 1 }, sheet: { value: sheet } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.#shells = (data?.list ?? []).map((shell, i) => ({ from: shell[0]!, to: shell[0]! + shell[1]! + LIFE + 8, make: () => this.#make(shell, data!.kinds[shell[2]!]!, i) }));
  }

  #make([start, flight, , x0, y0, z0, x1, y1, z1]: ReadonlyArray<number>, stars: NonNullable<ReplayData["fireworks"]>["kinds"][number], seed: number): THREE.Points {
    const random = randomOf(seed + 1);
    const list: Record<"position" | "speed" | "life" | "kind" | "tint" | "fade", number[]> = { position: [], speed: [], life: [], kind: [], tint: [], fade: [] };
    const color = (c: number) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
    const add = (at: ReadonlyArray<number>, speed: ReadonlyArray<number>, life: ReadonlyArray<number>, kind: ReadonlyArray<number>, tint: ReadonlyArray<number>, fade: ReadonlyArray<number>) => {
      list.position.push(...at);
      list.speed.push(...speed);
      list.life.push(...life);
      list.kind.push(...kind);
      list.tint.push(...tint);
      list.fade.push(...fade);
    };
    const span = () => 48 + Math.floor(random.next() * 12);
    const size = () => 0.075 * (random.next() * 0.5 + 0.5) * 2;
    const plain = [1, 1, 1];
    const keep = [0, 0, 0, 0];

    // 昇っていくあいだの、白い火の粉。だんだん速くなる
    const rise = (n: number) => (0.05 * n + 0.02 * n * n) / (0.05 * flight! + 0.02 * flight! * flight!);
    const drift = (n: number) => (1.15 ** n - 1) / (1.15 ** flight! - 1);
    for (let n = 0; n < flight!; n += 2) {
      const at = [x0! + (x1! - x0!) * drift(n), y0! + (y1! - y0!) * rise(n), z0! + (z1! - z0!) * drift(n)];
      add(at, [random.gauss() * 0.05, -(0.05 + 0.04 * n) * 0.5, random.gauss() * 0.05], [start! + n, span(), size(), 0], [SPARK, 0, 0], plain, keep);
    }

    const open = start! + flight!;
    const at = [x1!, y1!, z1!];
    stars.forEach(([shape, colors, fades, trail, twinkle], n) => {
      // 星が 2 つ以上あるときは、2 tick おきに開く
      const t = open + n * 2;
      if (n === 0) add(at, [0, 0, 0], [open, 4, 1, 0], [FLASH, 0, 0], color(colors[0] ?? 0x1e1b1b), keep);
      for (const v of burstOf(shape, random)) {
        const tint = color(colors[Math.floor(random.next() * colors.length)] ?? 0x1e1b1b);
        const fade = fades.length ? [...color(fades[Math.floor(random.next() * fades.length)]!), 1] : keep;
        const life = span();
        add(at, v, [t, life, size(), 0], [SPARK, twinkle, 0], tint, fade);
        if (trail) for (let k = TAIL; k < life / 2; k += TAIL) add(at, v, [t + k, life, size(), life / 2], [SPARK, twinkle, k], tint, fade);
      }
    });
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(list)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, name === "life" || name === "fade" ? 4 : 3));
    const points = new THREE.Points(geometry, this.#material);
    points.frustumCulled = false;
    points.renderOrder = 5;
    return points;
  }

  /** 出ている花火を、時刻に合わせる。height は、描く画面の高さ [画素] */
  sync(t: number, height: number) {
    this.#material.uniforms.now!.value = t;
    this.#material.uniforms.height!.value = height;
    const tick = Math.floor(t);
    if (tick === this.#tick) return;
    this.#tick = tick;
    const lit: ReadonlySet<Shell> = new Set(this.#shells.filter((s) => t >= s.from && t < s.to));
    for (const shell of this.#lit) {
      if (lit.has(shell)) continue;
      this.group.remove(shell.points!);
      shell.points!.geometry.dispose();
      delete shell.points;
    }
    for (const shell of lit) if (!shell.points) this.group.add((shell.points = shell.make()));
    this.#lit = lit;
  }
}
