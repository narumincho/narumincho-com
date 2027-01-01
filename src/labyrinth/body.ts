// 迷宮の中を歩く体。壁で止まり、1 ブロックの段差は自動で上り、足場がなければ落ちる
import type { World } from "../replay/world.ts";
import type { LabyrinthData } from "./data.ts";

/** 体の幅の半分と、頭の高さ */
const HALF = 0.27;
const TALL = 1.75;
/** 上れる段差 */
const STEP = 1.05;
const GRAVITY = 24;
const FALL_MAX = 30;
/** 1 回に動かす長さ。壁をすり抜けないように、細かく分ける */
const STRIDE = 0.1;
/** 立っている床を調べる深さ */
const FLOOR = 0.02;
/** 形はあっても、ゲームと同じく体がぶつからないもの */
const PASS = /(_sign|_banner|_pressure_plate|^vine|^redstone_wire|(^|_)rail)$/;

export class Body {
  x = 0;
  /** 足の高さ */
  y = 0;
  z = 0;
  #fall = 0;
  readonly #world: World;
  /** palette の番号ごとに、体がぶつかるか。undefined は、形で決める */
  readonly #hard: ReadonlyArray<boolean | undefined>;

  constructor(world: World, { palette }: LabyrinthData) {
    this.#world = world;
    this.#hard = palette.map((p) => (p?.k === "t" ? true : p && PASS.test(p.n) ? false : undefined));
  }

  put(x: number, y: number, z: number) {
    [this.x, this.y, this.z] = [x, y, z];
    this.#fall = 0;
  }

  /** 下に何もない、世界の外か */
  #outside(x: number, z: number): boolean {
    for (let y = Math.floor(this.y + STEP); y >= 0; y--) if (this.solid(x, y, z)) return false;
    return true;
  }

  /** ガラスの床にも立てるようにする。看板や、ドアや柵のように細いものは通り抜ける */
  solid(x: number, y: number, z: number): boolean {
    return this.#hard[this.#world.at(Math.floor(x), Math.floor(y), Math.floor(z))] ?? this.#world.isSolid(x, y, z, true);
  }
  #hits(x: number, y: number, z: number): boolean {
    for (const dx of [-HALF, HALF]) {
      for (const dz of [-HALF, HALF]) {
        for (let h = 0.01; h < TALL; h += 0.43) if (this.solid(x + dx, y + h, z + dz)) return true;
        if (this.solid(x + dx, y + TALL, z + dz)) return true;
      }
    }
    return false;
  }

  /** 横に動く。ぶつかったら、段差なら上り、壁なら沿って進む */
  walk(dx: number, dz: number) {
    const n = Math.ceil(Math.hypot(dx, dz) / STRIDE);
    for (let i = 0; i < n; i++) {
      this.#push(dx / n, 0);
      this.#push(0, dz / n);
    }
  }
  #push(dx: number, dz: number) {
    const [x, z] = [this.x + dx, this.z + dz];
    // 世界の端から落ちないようにする。外から中へは戻れる
    if (this.#outside(x, z) && !this.#outside(this.x, this.z)) return;
    // 落ちている途中では、段差を上れない
    for (let up = 0; up <= (this.#fall === 0 ? STEP : 0); up += 0.125) {
      if (this.#hits(x, this.y + up, z)) continue;
      [this.x, this.y, this.z] = [x, this.y + up, z];
      return;
    }
  }

  /** 落ちる。動いたら true。世界の外では、落ちずに浮いている */
  sink(dt: number): boolean {
    if (this.#hits(this.x, this.y - FLOOR, this.z) || this.#outside(this.x, this.z)) {
      this.#fall = 0;
      return false;
    }
    this.#fall = Math.min(FALL_MAX, this.#fall + GRAVITY * dt);
    const n = Math.ceil((this.#fall * dt) / STRIDE);
    for (let i = 0; i < n; i++) {
      // いちばん下より落ちたら、そこで止まる
      if (this.y <= 0 || this.#hits(this.x, this.y - STRIDE, this.z)) {
        while (this.y > 0 && !this.#hits(this.x, this.y - FLOOR, this.z)) this.y -= FLOOR;
        break;
      }
      this.y -= STRIDE;
    }
    return true;
  }
}
