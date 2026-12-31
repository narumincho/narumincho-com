// 積んだブロックと、崩れていくようすの 3D 表示
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { COLORS } from "./color.ts";
import { hasCarpet, hasPowder, isLight } from "./cells.ts";
import { dropAt, type Fall } from "./fall.ts";
import { DIRECTIONS, neighbor, type Plan, random, TRIGGER_HEIGHT } from "./plan.ts";

export const VIEWS = ["slant", "above", "ground", "trigger"] as const;
/** カメラの置き方。ななめ, 真上, 地上から見上げる, 壊すブロックのそば */
export type View = (typeof VIEWS)[number];

const CARPET_THICKNESS = 1 / 16;
/** 外れてアイテムになったカーペットと松明の大きさ */
const ITEM = 0.3;

/** ゲームの画像は使わず、ブロックの表面のざらざらを描く。色は、ブロックごとに掛ける */
const grain = (seed: number, shade: (x: number, y: number, r: number) => number): THREE.CanvasTexture => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(16, 16);
  const rng = random(seed);
  for (let i = 0; i < 256; i++) {
    const v = shade(i % 16, i >> 4, rng());
    image.data.set([v, v, v, 255], i * 4);
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

const box = (x: number, y: number, z: number): THREE.BoxGeometry => new THREE.BoxGeometry(x, y, z).translate(0.5, y / 2, 0.5);

/** 壁に付いた松明。support は DIRECTIONS の番号 */
const torchGeometry = (support: number): THREE.BufferGeometry => {
  const stick = new THREE.BoxGeometry(2 / 16, 10 / 16, 2 / 16, 1, 5, 1);
  const position = stick.getAttribute("position");
  const colors: number[] = [];
  const [wood, fire] = [new THREE.Color(0x7a5a34), new THREE.Color(0xffd65c)];
  for (let i = 0; i < position.count; i++) {
    const c = position.getY(i) > 0.18 ? fire : wood;
    colors.push(c.r, c.g, c.b);
  }
  stick.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  // 根もとを北の壁に付けて、上を南へ傾けてから、支えの向きに回す
  const turn = { north: 0, west: Math.PI / 2, south: Math.PI, east: -Math.PI / 2 }[DIRECTIONS[support]!];
  return stick.rotateX(Math.PI / 8).translate(0, 0.5, -0.32).rotateY(turn).translate(0.5, 0, 0.5);
};

/** たくさん並べる同じ形のブロックと、それぞれのマス */
interface Pile {
  readonly mesh: THREE.InstancedMesh;
  readonly cells: ReadonlyArray<number>;
}

/** n 個目のブロックの行列に、大きさと場所を書く */
const place = (array: Record<number, number>, n: number, scale: number, x: number, y: number, z: number): void => {
  const at = n * 16;
  array[at] = array[at + 5] = array[at + 10] = scale;
  array[at + 12] = x;
  array[at + 13] = y;
  array[at + 14] = z;
};

export class Viewer {
  readonly #renderer: THREE.WebGLRenderer;
  readonly #scene = new THREE.Scene();
  readonly #perspective = new THREE.PerspectiveCamera(50, 1, 0.5, 3000);
  /** 真上から見るとき。高さの違うブロックがずれずに、地図と同じ絵に見える */
  readonly #flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000);
  readonly #controls: OrbitControls;
  readonly #resize: ResizeObserver;
  readonly #geometry = { cube: box(1, 1, 1), carpet: box(1, CARPET_THICKNESS, 1), torches: [0, 1, 2, 3].map(torchGeometry) };
  readonly #material: { wool: THREE.Material; powder: THREE.Material; glass: THREE.Material; torch: THREE.Material; lamp: THREE.Material };
  readonly #floor: THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;
  readonly #trigger: THREE.Object3D;
  #built = new THREE.Group();
  #plan?: Plan;
  #fall?: Fall;
  #powder?: Pile;
  #carpet?: Pile;
  #torches: ReadonlyArray<Pile> = [];
  #frame = 0;

  /** WebGL を使えないブラウザでは、例外を投げる */
  constructor(canvas: HTMLCanvasElement) {
    this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.#renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.#scene.background = new THREE.Color(0x9cc4e4);
    this.#scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c4a8, 2.4));
    const sun = new THREE.DirectionalLight(0xfff4dd, 1.1);
    sun.position.set(0.5, 1, 0.8);
    this.#scene.add(sun);

    const wool = grain(1, (x, y, r) => 222 + 22 * r + ((x + (y >> 1)) % 4 === 0 ? -14 : 8));
    const powder = grain(2, (_x, _y, r) => 214 + 40 * r);
    const stone = grain(3, (x, y, r) => (x === 0 || y === 0 ? 205 : 236) + 12 * r);
    this.#material = {
      wool: new THREE.MeshLambertMaterial({ map: wool }),
      powder: new THREE.MeshLambertMaterial({ map: powder }),
      glass: new THREE.MeshBasicMaterial({ map: stone }),
      torch: new THREE.MeshBasicMaterial({ vertexColors: true }),
      lamp: new THREE.MeshBasicMaterial({ map: stone, color: 0xe3f2d3 }),
    };

    this.#floor = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: stone.clone(), color: 0x9d9d9d }));
    this.#scene.add(this.#floor);

    this.#trigger = new THREE.Group();
    this.#trigger.add(new THREE.Mesh(this.#geometry.cube, new THREE.MeshLambertMaterial({ map: stone, color: 0x8a8a8a })));
    const mark = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06)), new THREE.LineBasicMaterial({ color: 0xff5a1f, depthTest: false }));
    mark.position.set(0.5, 0.5, 0.5);
    mark.renderOrder = 1;
    this.#trigger.add(mark);
    this.#scene.add(this.#trigger, this.#built);

    this.#controls = new OrbitControls(this.#perspective, canvas);
    this.#controls.enableDamping = true;
    this.#controls.minDistance = 3;
    this.#controls.maxDistance = 900;
    this.#controls.addEventListener("change", () => this.#ask());
    this.#resize = new ResizeObserver(() => this.#fit());
    this.#resize.observe(canvas);
    this.#fit();
  }

  /** 変わったところがあるときだけ描く */
  #ask() {
    this.#frame ||= requestAnimationFrame(() => {
      this.#frame = 0;
      // 指を離したあともしばらく動くあいだは、change が続けて来る
      this.#controls.update();
      this.#renderer.render(this.#scene, this.#controls.object);
    });
  }

  #fit() {
    const { clientWidth: w, clientHeight: h } = this.#renderer.domElement;
    if (w === 0 || h === 0) return;
    this.#renderer.setSize(w, h, false);
    this.#perspective.aspect = w / h;
    this.#perspective.updateProjectionMatrix();
    this.#fitFlat();
    this.#ask();
  }

  /** 真上から見るカメラに、絵の全体がちょうど入るようにする */
  #fitFlat() {
    const { aspect } = this.#perspective;
    const half = ((this.#plan?.size ?? 1) / 2) * 1.04;
    this.#flat.right = half * Math.max(1, aspect);
    this.#flat.top = half * Math.max(1, 1 / aspect);
    this.#flat.left = -this.#flat.right;
    this.#flat.bottom = -this.#flat.top;
    this.#flat.updateProjectionMatrix();
  }

  #pile(cells: ReadonlyArray<number>, geometry: THREE.BufferGeometry, material: THREE.Material, colorOf?: (cell: number) => number): Pile {
    const mesh = new THREE.InstancedMesh(geometry, material, cells.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 落ちて形が変わるので、画面の外かどうかを調べて省くことはしない
    mesh.frustumCulled = false;
    if (colorOf) {
      const color = new THREE.Color();
      for (const [n, cell] of cells.entries()) {
        const [r, g, b] = COLORS[colorOf(cell)]!.rgb;
        // 表の色は、平らなところの地図の明るさ (255 分の 220) になっている
        mesh.setColorAt(n, color.setRGB(r / 220, g / 220, b / 220, THREE.SRGBColorSpace));
      }
    }
    this.#built.add(mesh);
    return { mesh, cells };
  }

  setPlan(plan: Plan, fall: Fall) {
    this.#clear();
    this.#plan = plan;
    this.#fall = fall;
    const { size, kinds, heights, supports, before, after, trigger } = plan;
    this.#floor.scale.set(size, 1, size);
    // 明かりのブロックと同じ段なので、重なってちらつかないように、少しだけ下げる
    this.#floor.position.set(size / 2, -0.51, size / 2);
    this.#floor.material.map!.repeat.set(size, size);
    this.#fitFlat();
    const cells = (test: (cell: number) => boolean) => [...kinds.keys()].filter(test);
    const still = (list: ReadonlyArray<number>, y: number, geometry: THREE.BufferGeometry, material: THREE.Material, colorOf?: (cell: number) => number) => {
      const { mesh } = this.#pile(list, geometry, material, colorOf);
      for (const [n, cell] of list.entries()) place(mesh.instanceMatrix.array, n, 1, cell % size, y, Math.floor(cell / size));
    };
    const afterOf = (cell: number) => after[cell]!;
    still(cells((i) => !hasPowder(kinds[i]!) && !isLight(kinds[i]!)), 0, this.#geometry.cube, this.#material.wool, afterOf);
    const lights = cells((i) => isLight(kinds[i]!));
    still(lights, 0, this.#geometry.cube, this.#material.glass, afterOf);
    still(lights, -1, this.#geometry.cube, this.#material.lamp);
    this.#powder = this.#pile(cells((i) => hasPowder(kinds[i]!)), this.#geometry.cube, this.#material.powder, afterOf);
    this.#carpet = this.#pile(cells((i) => hasCarpet(kinds[i]!)), this.#geometry.carpet, this.#material.wool, (cell) => before[cell]!);
    this.#torches = this.#geometry.torches.map((geometry, k) => this.#pile(cells((i) => heights[i]! > 0 && supports[i] === k), geometry, this.#material.torch));
    this.#trigger.position.set(trigger % size, TRIGGER_HEIGHT, Math.floor(trigger / size));
    this.setTick(0);
  }

  /** いちばん下のブロックを壊してからの時刻 */
  setTick(tick: number) {
    const [plan, fall, powder, carpet] = [this.#plan, this.#fall, this.#powder, this.#carpet];
    if (!plan || !fall || !powder || !carpet) return;
    const { size } = plan;
    this.#trigger.visible = tick <= 0;
    const move = ({ mesh, cells }: Pile, placeOf: (cell: number, n: number, array: Record<number, number>) => void) => {
      const array = mesh.instanceMatrix.array;
      for (let n = 0; n < cells.length; n++) placeOf(cells[n]!, n, array);
      mesh.instanceMatrix.needsUpdate = true;
    };
    move(powder, (cell, n, array) => {
      const height = plan.heights[cell]!;
      place(array, n, 1, cell % size, height - dropAt(tick - fall.powder[cell]!, height), Math.floor(cell / size));
    });
    /** 支えが無くなったら、小さなアイテムになって落ち、着いたら消える */
    const item = (cell: number, n: number, array: Record<number, number>, height: number, from: number, ground: number) => {
      const [x, z] = [cell % size, Math.floor(cell / size)];
      const passed = tick - from;
      if (passed <= 0) return place(array, n, 1, x, height, z);
      const drop = dropAt(passed, height - ground);
      const margin = (1 - ITEM) / 2;
      place(array, n, drop >= height - ground ? 0 : ITEM, x + margin, height - drop, z + margin);
    };
    move(carpet, (cell, n, array) => {
      const powdered = hasPowder(plan.kinds[cell]!);
      const height = plan.heights[cell]! + (powdered ? 1 : 0);
      item(cell, n, array, height, powdered ? fall.powder[cell]! : fall.torch[cell]!, 1);
    });
    for (const torch of this.#torches) {
      // はじめのブロックを壊した瞬間 (0) までは、付いている
      move(torch, (cell, n, array) => item(cell, n, array, plan.heights[cell]! - 1, fall.torch[cell]!, 0));
    }
    this.#ask();
  }

  look(view: View) {
    const plan = this.#plan;
    if (!plan) return;
    const half = plan.size / 2;
    const { aspect, fov } = this.#perspective;
    /** 半径 radius の球が、画面に収まる距離 */
    const away = (radius: number) => radius / Math.sin(Math.min(1, aspect) * (fov / 2) * (Math.PI / 180));
    const [x, z] = [(plan.trigger % plan.size) + 0.5, Math.floor(plan.trigger / plan.size) + 0.5];
    const start = plan.start;
    const target = new THREE.Vector3();
    const offset = new THREE.Vector3();
    if (view === "slant") {
      target.set(half, plan.top * 0.42, half);
      offset.set(0.75, 0.42, 1).setLength(away(Math.hypot(half, plan.top / 2) * 0.95));
    } else if (view === "above") {
      // 真上だと上下の向きが決まらないので、ほんの少しだけ南に寄せて、北を上にする
      target.set(half, 0, half);
      offset.set(0, 600, 0.01);
    } else if (view === "ground") {
      target.set(half, plan.top * 0.3, half);
      offset.set(half * 0.2, 1.6 - plan.top * 0.3, half * 1.25);
    } else {
      target.set(x, TRIGGER_HEIGHT + 0.6, z);
      // 支えている松明が見えるように、横から見る
      const side = DIRECTIONS.findIndex((_, k) => neighbor(plan.size, plan.trigger, k) === start);
      offset.set(side < 2 ? 4.5 : 1.5, 1.2, side < 2 ? 1.5 : 4.5);
    }
    const camera = view === "above" ? this.#flat : this.#perspective;
    this.#flat.zoom = 1;
    this.#flat.updateProjectionMatrix();
    camera.position.copy(target).add(offset);
    this.#controls.object = camera;
    this.#controls.target.copy(target);
    this.#controls.update();
    this.#ask();
  }

  #clear() {
    for (const child of this.#built.children) if (child instanceof THREE.InstancedMesh) child.dispose();
    this.#built.clear();
  }

  dispose() {
    cancelAnimationFrame(this.#frame);
    this.#resize.disconnect();
    this.#controls.dispose();
    this.#clear();
    this.#renderer.dispose();
  }
}
