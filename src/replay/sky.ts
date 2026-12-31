// 空。ゲームと同じ式で、時刻と天気から、空・地平線・朝焼けと夕焼けの色を決め、太陽・月・星を出す。
// 式は Minecraft 1.21.1 の Level.getSkyColor, FogRenderer.setupColor, LevelRenderer.renderSky と同じ
import * as THREE from "three";
import { map3 } from "../lib/tuple.ts";
import type { SkyData } from "./data.ts";

// tools.ts は画面がないと動かないので、テストできるように使わない
const { clamp } = THREE.MathUtils;

type Rgb = [number, number, number];
const TURN = Math.PI * 2;
/** 描画距離 [ブロック]。空と地平線の色が、この距離で混ざりきる。ドミノ倒しの動画の、地平線の色から決めた (10 チャンク) */
const VIEW = 160;
/** 地平線の色に、空の色がどれだけ混ざるか */
const BLEND = 1 - (0.25 + (0.75 * (VIEW / 16)) / 32) ** 0.25;
/** 空を貼る大きさ。カメラと一緒に動くので、描ける範囲に入っていればよい */
const SIZE = 100;

const rgb = (c: number): Rgb => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

/** その時刻の値。間はまっすぐつなぐ */
const between = (log: ReadonlyArray<[number, number]>, t: number): number => {
  const i = log.findLastIndex((e) => e[0] <= t);
  const a = log[i];
  const b = log[i + 1];
  if (!a) return 0;
  // 長く空いているあいだは、変わっていない
  if (!b || b[0] - a[0] > 40) return a[1];
  return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
};

export interface SkyLook {
  /** 太陽の回り具合 (0 が真昼、0.5 が真夜中) */
  angle: number;
  sky: Rgb;
  /** 地平線と、地平線より下の色 */
  fog: Rgb;
  /** 朝焼けと夕焼け。無いときは濃さが 0 */
  glow: [...Rgb, alpha: number];
  /** 星の明るさ */
  stars: number;
  /** 太陽と月の濃さ */
  lights: number;
  /** 月の満ち欠け (0 が満月、4 が新月) */
  phase: number;
}

/** その時刻の空 */
export const lookOf = (data: SkyData, t: number): SkyLook => {
  if (data.still) return { angle: 0, sky: rgb(data.fog), fog: rgb(data.fog), glow: [0, 0, 0, 0], stars: 0, lights: 0, phase: 0 };
  const [from, at, runs] = data.time.findLast((e) => e[0] <= t) ?? data.time[0]!;
  const time = at + (runs ? t - from : 0);
  const turn = (((time / 24000 - 0.25) % 1) + 1) % 1;
  const angle = (turn * 2 + 0.5 - Math.cos(turn * Math.PI) / 2) / 3;
  const high = Math.cos(angle * TURN);
  const day = clamp(high * 2 + 0.5, 0, 1);
  const rain = between(data.rain, t);
  const thunder = between(data.thunder, t) * rain;

  let sky = map3(rgb(data.sky), (v) => v * day);
  for (const [amount, dim] of [[rain, 0.6], [thunder, 0.2]] as const) {
    const grey = (sky[0] * 0.3 + sky[1] * 0.59 + sky[2] * 0.11) * dim;
    sky = map3(sky, (v) => v + (grey - v) * amount * 0.75);
  }
  const base = rgb(data.fog);
  const fog = map3([0.94, 0.94, 0.91], (k, i) => {
    const v = base[i]! * (day * k + 1 - k);
    return (v + (sky[i]! - v) * BLEND) * (1 - rain * (i === 2 ? 0.4 : 0.5)) * (1 - thunder * 0.5);
  });

  const f = (high / 0.4) * 0.5 + 0.5;
  const glow: SkyLook["glow"] = Math.abs(high) <= 0.4 ? [f * 0.3 + 0.7, f * f * 0.7 + 0.2, 0.2, (1 - (1 - Math.sin(f * Math.PI)) * 0.99) ** 2] : [0, 0, 0, 0];
  return {
    angle,
    sky,
    fog,
    glow,
    stars: clamp(1 - (high * 2 + 0.25), 0, 1) ** 2 * 0.5 * (1 - rain),
    lights: 1 - rain,
    phase: ((Math.floor(time / 24000) % 8) + 8) % 8,
  };
};

/** 太陽のほうを見ているとき、地平線の色に朝焼けや夕焼けが混ざる。x はカメラの向きの東西 (東が正) */
export const hazeOf = ({ angle, fog, glow }: SkyLook, x: number): Rgb => {
  const toward = Math.max(0, Math.sin(angle * TURN) > 0 ? -x : x) * glow[3];
  return map3(fog, (v, i) => v + (glow[i]! - v) * toward);
};

/** 奥のものより先に描き、あとから描くものに隠れるようにする */
const BACK = { depthTest: false, depthWrite: false, fog: false } as const;

/** 絵 (public/replay/sky.png) の中の場所 [左, 上, 幅, 高さ] */
const SHEET = 128;
const SUN = [0, 64, 32, 32] as const;
const uvOf = (g: THREE.BufferGeometry, [x, y, w, h]: readonly [number, number, number, number]) => {
  const [u0, u1, v0, v1] = [x / SHEET, (x + w) / SHEET, 1 - (y + h) / SHEET, 1 - y / SHEET];
  g.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
};

export class Sky {
  readonly group = new THREE.Group();
  /** 地平線の色。遠くのものも、この色にかすむ */
  readonly haze = new THREE.Color(0x9cc4de);
  readonly #data: SkyData | undefined;
  readonly #dome: THREE.ShaderMaterial | undefined;
  readonly #glow: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;
  readonly #wheel = new THREE.Group();
  readonly #lights: THREE.MeshBasicMaterial | undefined;
  readonly #stars: THREE.MeshBasicMaterial | undefined;
  readonly #moon = new THREE.PlaneGeometry(40, 40);
  readonly #front = new THREE.Vector3();
  #look: SkyLook | undefined;
  #phase = -1;

  constructor(data: SkyData | undefined, sheet: THREE.Texture) {
    this.#data = data;
    if (!data) return;
    const add = (mesh: THREE.Mesh, order: number, parent: THREE.Object3D = this.group) => {
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      parent.add(mesh);
    };

    // 頭の上 16 ブロックにある円い板を見上げたのと同じ混ざり方
    this.#dome = new THREE.ShaderMaterial({
      ...BACK,
      side: THREE.BackSide,
      uniforms: { sky: { value: new THREE.Color() }, haze: { value: this.haze } },
      vertexShader: "varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform vec3 sky;
        uniform vec3 haze;
        varying vec3 at;
        void main() {
          float far = at.y > 0.0 ? 16.0 * length(at.xz) / at.y : 1e6;
          gl_FragColor = vec4(mix(sky, haze, smoothstep(0.0, ${VIEW.toFixed(1)}, max(16.0, far))), 1.0);
        }`,
    });
    add(new THREE.Mesh(new THREE.SphereGeometry(SIZE, 32, 24), this.#dome), -100);

    // 朝焼けと夕焼け。太陽のある地平線から広がる扇
    const fan = [0, 1, 0];
    const faces: number[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * TURN;
      fan.push(Math.sin(a) * 1.2, Math.cos(a) * 1.2, -Math.cos(a) * 0.4);
      if (i) faces.push(0, i, i + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(fan, 3));
    geometry.setIndex(faces);
    const material = new THREE.ShaderMaterial({
      ...BACK,
      side: THREE.DoubleSide,
      // transparent にすると、建物より後に描かれてしまう
      blending: THREE.CustomBlending,
      // 画面の不透明度は変えない。変えると、ページの背景が透けて白っぽくなる
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: { glow: { value: new THREE.Vector4() } },
      vertexShader: `
        uniform vec4 glow;
        varying float strength;
        void main() {
          bool center = position.x == 0.0 && position.y == 1.0;
          strength = center ? glow.a : 0.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * ${SIZE}.0, position.z * ${SIZE}.0 * glow.a, 1.0);
        }`,
      fragmentShader: "uniform vec4 glow; varying float strength; void main() { gl_FragColor = vec4(glow.rgb, strength); }",
    });
    this.#glow = new THREE.Mesh(geometry, material);
    this.#glow.matrixAutoUpdate = false;
    add(this.#glow, -99);

    const plus = { ...BACK, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
    this.#lights = new THREE.MeshBasicMaterial({ ...plus, map: sheet });
    const sun = new THREE.PlaneGeometry(60, 60);
    uvOf(sun, SUN);
    const disc = (g: THREE.PlaneGeometry, y: number) => {
      const m = new THREE.Mesh(g, this.#lights);
      m.position.y = y;
      m.rotation.x = y > 0 ? Math.PI / 2 : -Math.PI / 2;
      add(m, -97, this.#wheel);
    };
    disc(sun, SIZE);
    disc(this.#moon, -SIZE);

    // 星。並びは毎回同じになるようにする
    let seed = 10842;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const star = new THREE.PlaneGeometry(2, 2);
    this.#stars = new THREE.MeshBasicMaterial({ ...plus });
    const stars = new THREE.InstancedMesh(star, this.#stars, 780);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < stars.count;) {
      const v = new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
      const size = 0.15 + random() * 0.1;
      if (v.lengthSq() > 1 || v.lengthSq() < 0.01) continue;
      dummy.position.copy(v.setLength(SIZE));
      dummy.lookAt(0, 0, 0);
      dummy.rotateZ(random() * TURN);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      stars.setMatrixAt(i++, dummy.matrix);
    }
    add(stars, -98, this.#wheel);
    this.group.add(this.#wheel);
  }

  /** 時刻に合わせる */
  sync(t: number) {
    if (!this.#data) return;
    const look = (this.#look = lookOf(this.#data, t));
    this.#dome!.uniforms.sky!.value.setRGB(...look.sky);
    const [r, g, b, a] = look.glow;
    this.#glow!.visible = a > 0;
    this.#glow!.material.uniforms.glow!.value.set(r, g, b, a);
    this.#glow!.matrix.makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ((Math.sin(look.angle * TURN) < 0 ? Math.PI : 0) + Math.PI / 2));
    this.#wheel.rotation.set(0, -Math.PI / 2, 0);
    this.#wheel.rotateX(look.angle * TURN);
    this.#wheel.visible = look.lights > 0;
    this.#lights!.color.setScalar(look.lights);
    this.#stars!.color.setScalar(look.stars);
    if (look.phase !== this.#phase) {
      this.#phase = look.phase;
      uvOf(this.#moon, [(look.phase % 4) * 32, Math.floor(look.phase / 4) * 32, 32, 32]);
    }
  }

  /** 描くカメラに合わせる。地平線の色は、カメラの向きでも変わる */
  aim(lens: THREE.Camera) {
    this.group.position.copy(lens.position);
    if (this.#look) this.haze.setRGB(...hazeOf(this.#look, lens.getWorldDirection(this.#front).x));
  }
}
