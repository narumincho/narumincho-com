// どこから見るか。カット割り (第1回の動画か、自動カメラ)・人の視点・鬼を追う・全体・自由カメラを切り替えて、カメラを置く。
// カット割りのときにカメラを置くのは stage.ts
import * as THREE from "three";
import type { Replay, ReplayData, Shot } from "./data.ts";
import type { Look, Mode } from "./link.ts";
import type { Player, State } from "./player.ts";
import { clamp, RAD } from "./tools.ts";
import type { World } from "./world.ts";

/** 向き (度) → 長さ 1 の矢印 */
export const direction = (yaw: number, pitch: number) =>
  new THREE.Vector3(-Math.sin(yaw * RAD) * Math.cos(pitch * RAD), -Math.sin(pitch * RAD), Math.cos(yaw * RAD) * Math.cos(pitch * RAD));

/** 全体の表示の、見ている先と、カメラまでの距離と向き (ラジアン) */
interface Orbit {
  x: number;
  y: number;
  z: number;
  distance: number;
  yaw: number;
  pitch: number;
}

/** 自由カメラを動かす向き。それぞれ -1〜1 */
export interface Move {
  forward: number;
  side: number;
  up: number;
  fast: boolean;
}

/** はじめの全体の表示。みんなの真ん中のあたりを上から見る */
const firstOrbit = (data: ReplayData, world: World, players: readonly Player[], t: number): Orbit => {
  if (data.view) {
    const [x, y, z, yaw, pitch, distance] = data.view;
    return { x, y, z, distance, yaw: yaw * RAD, pitch: pitch * RAD };
  }
  const states = players.map((p) => p.state(Math.max(t, data.games[0]?.start ?? 0)));
  const shown = states.filter((s) => s.on);
  const mean = (f: (s: State) => number) => {
    const v = (shown.length ? shown : states).map(f).sort((a, b) => a - b);
    return v[v.length >> 1] ?? 0;
  };
  // 試合では、2 つのチームのまんなかを見る
  const between = data.versus?.length ? { x: data.size[0] / 2, y: mean((s) => s.y), z: data.size[2] / 2 } : undefined;
  const orbit = { x: mean((s) => s.x), y: mean((s) => s.y), z: mean((s) => s.z), distance: 75, yaw: 0.6, pitch: 0.9, ...between };
  if (data.underground) return orbit;

  // 穴の底や木の陰など、手前がふさがっていて見えないときは、見やすい向きを探す
  let best = Number.POSITIVE_INFINITY;
  for (const pitch of [0.9, 1.2, 1.45]) {
    for (const yaw of [0.6, 2.2, 3.7, 5.3]) {
      let blocked = 0;
      const c = Math.cos(pitch);
      for (let d = 25; d <= orbit.distance; d++) {
        if (world.isSolid(orbit.x + d * c * Math.sin(yaw), orbit.y + d * Math.sin(pitch), orbit.z + d * c * Math.cos(yaw))) blocked++;
      }
      if (blocked < best) {
        best = blocked;
        [orbit.yaw, orbit.pitch] = [yaw, pitch];
      }
    }
  }
  return orbit;
};

export class Camera {
  readonly lens = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 700);
  readonly #data: ReplayData;
  readonly #world: World;
  readonly #players: readonly Player[];
  readonly #changed: () => void;
  readonly orbit: Orbit;
  /** 見ている人。-1 は全体 */
  view = -1;
  /** 最後に見ていた人。はじめは録画した人 */
  #lastView: number;
  /** fp: 1人称, tp: 3人称 (背中側から), front: 3人称 (正面から) */
  mode: Mode = "tp";
  /** カメラをカット割り (第1回の動画か、自動カメラ) に任せているとき、その一覧 */
  cuts: readonly Shot[] | undefined;
  /** 3人称で、ドラッグして変えた向き (その人の向きとは関係なく固定)。undefined なら背中側から見る */
  #around: { yaw: number; pitch: number } | undefined;
  #aroundDistance = 4.2;
  /** カメラを自分で (またはリンクで) 選んだか。選んでいなければ、カット割りを読み込めしだい始める */
  picked = false;
  /** 鬼を自動で追う */
  chasing = false;
  /** 自由カメラの場所と向き */
  fly: { x: number; y: number; z: number; yaw: number; pitch: number } | undefined;
  #flySpeed = 12;

  /** changed は、見る相手や見方が変わったときに呼ぶ */
  constructor({ data }: Replay, world: World, players: readonly Player[], t: number, changed: () => void) {
    this.#data = data;
    this.#world = world;
    this.#players = players;
    this.#changed = changed;
    this.#lastView = Math.max(0, data.players.findIndex((p) => p.local));
    this.orbit = firstOrbit(data, world, players, t);
  }

  // ---------- 何を見るか
  /** 会場の全体を映している。追う鬼がまだいないあいだも含む */
  get overview(): boolean { return this.view < 0 && !this.fly && !this.cuts; }

  /** 人の視点にする。-1 なら全体 */
  select(player: number, mode?: Mode) {
    this.picked = true;
    if (mode) this.mode = mode;
    this.view = player;
    this.chasing = false;
    this.#around = undefined;
    this.fly = undefined;
    this.cuts = undefined;
    this.#update();
  }

  startCuts(shots: readonly Shot[] | undefined) {
    this.cuts = shots;
    this.chasing = false;
    this.fly = undefined;
    this.view = -1;
    this.#update();
  }

  startChase() {
    this.picked = true;
    this.fly = undefined;
    this.cuts = undefined;
    this.#around = undefined;
    this.chasing = true;
    this.#update();
  }
  /** 鬼を追っていて、見ている人が鬼でなくなったら、いちばん新しく鬼になった人へ移る */
  followOni(t: number) {
    if (!this.chasing || (this.view >= 0 && this.#seesOni(this.view, t))) return;
    let best = -1;
    let since = Number.NEGATIVE_INFINITY;
    this.#players.forEach((p, i) => {
      const span = p.info.oni.find(([a, b]) => t >= a && t < b);
      if (span && span[0] > since && p.state(t).on) [since, best] = [span[0], i];
    });
    if (best >= 0 && best !== this.view) this.#chase(best);
  }
  /** 鬼を追っているときに、その時刻に鬼の人なら、その人から見せる */
  chaseFrom(player: number, t: number) {
    if (this.chasing && player >= 0 && this.#seesOni(player, t)) this.#chase(player);
  }
  #seesOni(player: number, t: number): boolean {
    const p = this.#players[player]!;
    return p.isOni(t) && p.state(t).on;
  }
  #chase(player: number) {
    this.view = player;
    this.#around = undefined;
    this.#update();
  }

  /** いまのカメラの場所から、自由カメラを始める */
  startFly() {
    if (this.fly) return;
    this.picked = true;
    const { x, y, z } = this.lens.position;
    this.fly = { x, y, z, ...this.#facing() };
    this.view = -1;
    this.cuts = undefined;
    this.chasing = false;
    this.#update();
  }

  /** ゲームの F5 と同じ順に、1人称 → 背中側 → 正面 と切り替える */
  cyclePerspective() {
    if (this.view < 0) this.select(this.#lastView, "fp");
    else this.#look(this.mode === "fp" ? "tp" : this.mode === "tp" ? "front" : "fp");
  }
  /** 1人称と 3人称を切り替える */
  togglePerspective() { this.#look(this.mode === "fp" ? "tp" : "fp"); }
  #look(mode: Mode) {
    this.mode = mode;
    this.#around = undefined;
    this.#update();
  }

  #update() {
    if (this.view >= 0) this.#lastView = this.view;
    this.#changed();
  }

  // ---------- 向きや遠さを変える
  /** いま向いている向き (度) */
  #facing() {
    const d = this.lens.getWorldDirection(new THREE.Vector3());
    return { yaw: Math.atan2(-d.x, d.z) / RAD, pitch: -Math.asin(clamp(d.y, -1, 1)) / RAD };
  }
  /** ドラッグした分だけ [px]、向きを変える */
  turn(dx: number, dy: number) {
    if (this.fly) {
      this.fly.yaw += dx * 0.25;
      this.fly.pitch = clamp(this.fly.pitch + dy * 0.25, -89.9, 89.9);
    } else if (this.view >= 0) {
      // その人を追ったまま、まわりを回る。1人称からなら 3人称に変わる
      this.#around ??= this.#facing();
      this.#around.yaw += dx * 0.34;
      this.#around.pitch = clamp(this.#around.pitch + dy * 0.34, -85, 85);
      if (this.mode !== "tp") {
        this.mode = "tp";
        this.#update();
      }
    } else {
      this.orbit.yaw -= dx * 0.006;
      this.orbit.pitch = clamp(this.orbit.pitch + dy * 0.006, -0.2, 1.55);
    }
  }
  /** 全体の表示で、見ている先を動かす */
  pan(dx: number, dy: number) {
    const { orbit } = this;
    const s = orbit.distance * 0.0018;
    orbit.x += (-Math.cos(orbit.yaw) * dx - Math.sin(orbit.yaw) * dy) * s;
    orbit.z += (Math.sin(orbit.yaw) * dx - Math.cos(orbit.yaw) * dy) * s;
  }
  /** 見ているものまでの距離を ratio 倍にする */
  zoom(ratio: number) {
    if (this.view >= 0) this.#aroundDistance = clamp(this.#aroundDistance * ratio, 1.5, 40);
    else this.orbit.distance = clamp(this.orbit.distance * ratio, 4, 300);
  }
  /** ホイールを回した分だけ、遠ざかる。自由カメラでは、動く速さを変える */
  wheel(delta: number) {
    if (this.fly) this.#flySpeed = clamp(this.#flySpeed * Math.exp(-delta * 0.001), 0.5, 80);
    else this.zoom(Math.exp(delta * 0.001));
  }

  // ---------- カメラを置く
  /** カット割りでないときのカメラを置く。current は見ている人のいまの様子 */
  place(current: State | undefined, dt: number, move: Move) {
    const { lens, orbit } = this;
    this.#setFov(70);
    if (this.fly) this.#placeFly(dt, move);
    else if (current) {
      const eye = new THREE.Vector3(current.x, current.y + (current.lying ? 0.4 : current.crouch ? 1.27 : 1.62), current.z);
      if (this.mode === "fp") {
        lens.position.copy(eye);
        lens.lookAt(eye.clone().add(direction(current.yaw, current.pitch)));
      } else {
        const from = this.#around ?? (this.mode === "front" ? { yaw: current.yaw + 180, pitch: -current.pitch } : current);
        this.#placeBehind(from, eye, this.#aroundDistance);
        // 狭いところでカメラが近すぎるときは、頭で画面がふさがるので体を消す
        if (lens.position.distanceTo(eye) < 0.9) this.#players[this.view]!.root.visible = false;
      }
    } else {
      const c = Math.cos(orbit.pitch);
      lens.position.set(orbit.x + orbit.distance * c * Math.sin(orbit.yaw), orbit.y + orbit.distance * Math.sin(orbit.pitch), orbit.z + orbit.distance * c * Math.cos(orbit.yaw));
      lens.lookAt(orbit.x, orbit.y, orbit.z);
    }
  }
  #setFov(fov: number) {
    const { lens } = this;
    if (lens.fov === fov && !lens.view?.enabled) return;
    lens.clearViewOffset();
    lens.fov = fov;
    lens.updateProjectionMatrix();
  }
  /** 向いているほうの反対側に置く。壁があれば、その手前で止まる */
  #placeBehind({ yaw, pitch }: { yaw: number; pitch: number }, eye: THREE.Vector3, distance: number) {
    const step = direction(yaw, pitch).multiplyScalar(-0.1);
    const p = eye.clone();
    for (let d = 0; d < distance; d += 0.1) {
      p.add(step);
      if (this.#world.isSolid(p.x, p.y, p.z, true)) {
        p.addScaledVector(step, -2);
        break;
      }
    }
    this.lens.position.copy(p);
    this.lens.lookAt(p.distanceTo(eye) > 0.05 ? eye : eye.clone().sub(step));
  }
  #placeFly(dt: number, { forward, side, up, fast }: Move) {
    const { lens, fly } = this;
    if (!fly) return;
    const f = direction(fly.yaw, 0);
    const speed = this.#flySpeed * (fast ? 2.5 : 1) * dt;
    const v = speed / Math.max(1, Math.hypot(forward, side));
    fly.x += (f.x * forward - f.z * side) * v;
    fly.z += (f.z * forward + f.x * side) * v;
    fly.y += up * speed;
    lens.position.set(fly.x, fly.y, fly.z);
    lens.lookAt(lens.position.clone().add(direction(fly.yaw, fly.pitch)));
  }

  // ---------- 共有リンク。座標はゲームの中と同じにする
  get look(): Look {
    const [ox, oy, oz] = this.#data.origin;
    const { cuts, fly, orbit } = this;
    if (cuts) return { kind: "auto" };
    if (fly) return { kind: "free", at: [fly.x + ox, fly.y + oy, fly.z + oz, fly.yaw, fly.pitch] };
    if (this.chasing) return { kind: "chase" };
    if (this.view >= 0) return { kind: "player", name: this.#players[this.view]!.info.name, mode: this.mode, turn: this.#around && [this.#around.yaw, this.#around.pitch, this.#aroundDistance] };
    return { kind: "all", at: [orbit.x + ox, orbit.y + oy, orbit.z + oz, orbit.yaw / RAD, orbit.pitch / RAD, orbit.distance] };
  }
  /** リンクのとおりに見る */
  open(look: Look) {
    const [ox, oy, oz] = this.#data.origin;
    if (look.kind === "free") {
      const [x, y, z, yaw, pitch] = look.at as [number, number, number, number, number];
      this.fly = { x: x - ox, y: y - oy, z: z - oz, yaw, pitch: clamp(pitch, -89.9, 89.9) };
    } else if (look.kind === "all") {
      const [x, y, z, yaw, pitch, distance] = look.at as [number, number, number, number, number, number];
      Object.assign(this.orbit, { x: x - ox, y: y - oy, z: z - oz, yaw: yaw * RAD, pitch: clamp(pitch * RAD, -0.2, 1.55), distance: clamp(distance, 4, 300) });
    } else if (look.kind === "chase") return this.startChase();
    else if (look.kind === "player") {
      const i = this.#players.findIndex((p) => p.info.name === look.name);
      if (i < 0) return;
      this.select(i, look.mode);
      if (look.turn) {
        this.#around = { yaw: look.turn[0]!, pitch: clamp(look.turn[1]!, -85, 85) };
        this.#aroundDistance = clamp(look.turn[2]!, 1.5, 40);
      }
    } else return;
    this.picked = true;
    this.#update();
  }
}
