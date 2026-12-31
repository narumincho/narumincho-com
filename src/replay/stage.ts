// 3D の場面を描くところ。カット割りでは、画面を分けて描くこともある
import * as THREE from "three";
import { direction } from "./camera.ts";
import type { ReplayData, Shot } from "./data.ts";
import { Fireworks } from "./fireworks.ts";
import { Glow, type GlowColor } from "./glow.ts";
import type { Player } from "./player.ts";
import { TEAMS } from "./scoreboard.ts";
import { Sky } from "./sky.ts";
import { scene as tagScene } from "./tags.ts";
import { $, clamp, RAD } from "./tools.ts";

/** 動画のカメラの位置を表すときの、動画の大きさ */
const FILM_WIDTH = 640;
const FILM_HEIGHT = 360;

/** keys ([時刻, 値, ...] の並び) の、その時刻の i 番目の値を返す関数 */
const mix = (keys: ReadonlyArray<ReadonlyArray<number>>, at: number) => {
  let k = 0;
  while (k + 1 < keys.length && keys[k + 1]![0]! <= at) k++;
  const a = keys[k]!;
  const b = keys[Math.min(keys.length - 1, k + 1)]!;
  const f = b[0]! > a[0]! ? clamp((at - a[0]!) / (b[0]! - a[0]!), 0, 1) : 0;
  return (i: number) => a[i]! + (b[i]! - a[i]!) * f;
};
const glowOf = (p: Player, t: number): GlowColor => {
  const team = p.team(t);
  return p.isOni(t) ? "red" : team === undefined ? "white" : TEAMS[team].kind;
};

export class Stage {
  readonly scene = new THREE.Scene();
  readonly #renderer: THREE.WebGLRenderer;
  readonly #lens: THREE.PerspectiveCamera;
  readonly #players: ReadonlyArray<Player>;
  readonly #sky: Sky;
  readonly #fireworks: Fireworks;
  readonly #size = new THREE.Vector2();
  /** 発光表示 (壁の向こうの人も枠で見える) を描くもの。使うまで用意しない */
  #glow: Glow | undefined;
  /** 発光表示がオン */
  glowing: boolean;
  /** 発光表示がオフでも枠を出す人 (自動カメラが、壁の向こうにいても見せる人) */
  shining: ReadonlyArray<number> = [];

  /** base: リプレイのデータのある場所 */
  constructor(lens: THREE.PerspectiveCamera, players: ReadonlyArray<Player>, glowing: boolean, data: ReplayData, base: string) {
    this.#lens = lens;
    this.#players = players;
    this.glowing = glowing;
    // テクスチャの色をそのまま出す (明るさは頂点の色に入っている)
    THREE.ColorManagement.enabled = false;
    const canvas = $<HTMLCanvasElement>("canvas");
    this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.#renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.#renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.#renderer.localClippingEnabled = true;
    // 太陽・月・火の粉の絵
    const sheet = new THREE.TextureLoader().load(`${base}sky.png`);
    sheet.magFilter = sheet.minFilter = THREE.NearestFilter;
    sheet.generateMipmaps = false;
    this.#sky = new Sky(data.sky, sheet);
    this.#fireworks = new Fireworks(data.fireworks, sheet);
    this.scene.add(this.#sky.group, this.#fireworks.group);
    const { haze } = this.#sky;
    this.scene.background = haze;
    // 高くまで積んだ会場は、離れて見るので、霞を薄くする
    this.scene.fog = data.view ? new THREE.Fog(haze, 300, 700) : new THREE.Fog(haze, 90, 320);
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      this.#renderer.setSize(r.width, r.height, false);
      lens.aspect = r.width / r.height;
      lens.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(canvas);
    resize();
  }

  /** その人が、枠で光って見えるか */
  shines(player: number): boolean { return this.glowing || this.shining.includes(player); }

  /** いまのカメラのまま描く */
  draw(t: number) {
    this.#prepare(t);
    tagScene.pane = 0;
    this.#draw(t);
  }
  #prepare(t: number) {
    this.#sky.sync(t);
    this.#fireworks.sync(t, this.#renderer.getDrawingBufferSize(this.#size).y);
  }
  #draw(t: number) {
    this.#sky.aim(this.#lens);
    this.#renderer.render(this.scene, this.#lens);
    if (!this.glowing && this.shining.length === 0) return;
    this.#glow ??= new Glow();
    this.#glow.render(this.#renderer, this.scene, this.#lens, this.#players.filter((p, i) => p.root.visible && this.shines(i)).map((p) => ({ model: p.model, color: glowOf(p, t) })));
  }

  /** カット割りのとおりにカメラを置いて描く */
  drawShot({ panes }: Shot, t: number) {
    this.#prepare(t);
    const renderer = this.#renderer;
    const lens = this.#lens;
    const { x: w, y: h } = renderer.getSize(new THREE.Vector2());
    // 動画の 1 画素の大きさ。動画に映っている範囲がすべて入るようにする
    const k = Math.min(w / FILM_WIDTH, h / FILM_HEIGHT);
    // 座標の表示などには、はじめの画面のカメラを使うので、最後に描く
    for (const [pane, { r, lens: [wide, cx, cy], keys, zoom }] of [...panes.entries()].toReversed()) {
      tagScene.pane = pane;
      const near = zoom ? clamp((t - zoom[0]) / (zoom[1] - zoom[0]), 0, 1) : 0;
      // はじめに勢いよく寄って、すっと止まる
      const fov = zoom ? wide + (zoom[2] - wide) * (1 - (1 - near) ** 3) : wide;
      const v = mix(keys, t);
      lens.position.set(v(1), v(2), v(3));
      lens.lookAt(lens.position.clone().add(direction(v(4), v(5))));
      lens.fov = (2 * Math.atan((h / k / FILM_HEIGHT) * Math.tan((fov * RAD) / 2))) / RAD;
      lens.setViewOffset(w, h, -cx * k, -cy * k, w, h);
      if (r) {
        // 動画の枠の端は、画面の端まで広げる
        const left = r[0] <= 0 ? 0 : w / 2 + (r[0] - FILM_WIDTH / 2) * k;
        const right = r[1] >= FILM_WIDTH ? w : w / 2 + (r[1] - FILM_WIDTH / 2) * k;
        const top = r[2] <= 0 ? 0 : h / 2 + (r[2] - FILM_HEIGHT / 2) * k;
        const bottom = r[3] >= FILM_HEIGHT ? h : h / 2 + (r[3] - FILM_HEIGHT / 2) * k;
        renderer.setScissor(left, h - bottom, right - left, bottom - top);
      }
      renderer.setScissorTest(r !== undefined);
      this.#draw(t);
    }
    renderer.setScissorTest(false);
  }
}
