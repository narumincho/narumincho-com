// 迷宮の中を歩く体。壁で止まり、1 ブロックの段差は自動で上り、足場がなければ落ちる。目の高さは、段差でも滑らかに動かす
import type { World } from "../replay/world.ts";
import type { LabyrinthData } from "./data.ts";

/** 体の幅の半分と、頭の高さ */
const HALF = 0.27;
const TALL = 1.75;
/** 足から目までの高さ */
const EYE = 1.62;
/** しゃがんだときの、頭と目の高さ */
const LOW_TALL = 1.45;
const LOW_EYE = 1.27;
/** 上れる段差。ゲームと同じく、しゃがんでいるあいだは 1 ブロックの段差を上らない */
const STEP = 1.05;
const LOW_STEP = 0.6;
/** 落ちずに、歩いたまま下りられる段差。階段とハーフブロックの 1 段 */
const DOWN = 0.55;
/** 段差を上り下りしたとき、目が足に追いつく速さ。大きいほど早く、小さいほど滑らか */
const CATCH_UP = 20;
const GRAVITY = 24;
const FALL_MAX = 30;
/** 1 回に動かす長さ。壁をすり抜けないように、細かく分ける */
const STRIDE = 0.1;
/** 立っている床を調べる深さ */
const FLOOR = 0.02;
/** 形はあっても、ゲームと同じく体がぶつからないもの */
const PASS = /(_sign|_banner|_pressure_plate|^vine|^redstone_wire|(^|_)rail)$/;

/** 階段の、上から見て 4 つに分けたところごとの、ぶつかる高さ [下, 上]。並びは x + z * 2 */
const columnsOf = (q: ReadonlyArray<number>): ReadonlyArray<readonly [low: number, high: number]> =>
  [0, 1, 2, 3].map((n) => {
    const [x, z] = [(n % 2) * 0.5 + 0.25, Math.floor(n / 2) * 0.5 + 0.25];
    const levels: number[] = [];
    for (let i = 0; i < q.length; i += 21) {
      const corners = [0, 1, 2, 3].map((c) => q.slice(i + 1 + c * 5, i + 4 + c * 5));
      const [xs, ys, zs] = [0, 1, 2].map((k) => corners.map((corner) => corner[k]!));
      const over = (values: ReadonlyArray<number>, v: number) => Math.min(...values) < v && v < Math.max(...values);
      // 上か下を向いた面のうち、そこを覆っているもの
      if (Math.max(...ys!) - Math.min(...ys!) < 0.01 && over(xs!, x) && over(zs!, z)) levels.push(ys![0]!);
    }
    return [Math.min(...levels), Math.max(...levels)];
  });

export class Body {
  x = 0;
  /** 足の高さ */
  y = 0;
  z = 0;
  #fall = 0;
  /** 段差を上り下りしたあと、目がまだ追いついていない高さと、その変わる速さ */
  #lag = 0;
  #speed = 0;
  /** しゃがんでいるか。キーを離しても、頭の上が低いあいだは立てない */
  #low = false;
  /** しゃがむキーを押しているか。押しているあいだは、ふちから落ちない */
  #careful = false;
  /** 足から目までの、いまの高さ。しゃがむときと立つときに、少しずつ変わる */
  #height = EYE;
  readonly #world: World;
  /** palette の番号ごとに、体がぶつかるか。undefined は、形で決める */
  readonly #hard: ReadonlyArray<boolean | undefined>;
  readonly #stairs: ReadonlyArray<ReturnType<typeof columnsOf> | undefined>;

  constructor(world: World, { palette }: LabyrinthData) {
    this.#world = world;
    this.#hard = palette.map((p) => (p?.k === "t" ? true : p && PASS.test(p.n) ? false : undefined));
    this.#stairs = palette.map((p) => (p?.q && p.n.endsWith("_stairs") ? columnsOf(p.q) : undefined));
  }

  /** 目の高さ */
  get eye(): number {
    return this.y + this.#height + this.#lag;
  }
  get low(): boolean {
    return this.#low;
  }

  /** そこに立たせる */
  put(x: number, y: number, z: number) {
    this.fly(x, y, z);
    this.#lag = this.#speed = 0;
    // 低いところなら、はじめからしゃがませる
    this.crouch(false);
    this.#height = this.#low ? LOW_EYE : EYE;
  }
  /** 壁に関わりなく、そこへ動かす */
  fly(x: number, y: number, z: number) {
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
    const [bx, by, bz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const v = this.#world.at(bx, by, bz);
    const stairs = this.#stairs[v];
    if (stairs) {
      const [low, high] = stairs[Math.floor((x - bx) * 2) + Math.floor((z - bz) * 2) * 2]!;
      return y - by > low && y - by < high;
    }
    return this.#hard[v] ?? this.#world.isSolid(x, y, z, true);
  }
  #hits(x: number, y: number, z: number, tall = this.#low ? LOW_TALL : TALL): boolean {
    // 階段の段は体より細いので、まんなかも調べる
    for (const dx of [-HALF, 0, HALF]) {
      for (const dz of [-HALF, 0, HALF]) {
        for (let h = 0.01; h < tall; h += 0.43) if (this.solid(x + dx, y + h, z + dz)) return true;
        if (this.solid(x + dx, y + tall, z + dz)) return true;
      }
    }
    return false;
  }

  /** しゃがむ、または立つ */
  crouch(want: boolean) {
    this.#careful = want;
    const { x, y, z } = this;
    this.#low = want || (this.#hits(x, y, z, TALL) && !this.#hits(x, y, z, LOW_TALL));
  }
  /** 飛ぶときのように、まわりに関わりなく立つ */
  stand() {
    this.#low = this.#careful = false;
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
    const standing = this.#fall === 0 && this.#hits(this.x, this.y - FLOOR, this.z);
    // しゃがんでいるときは、ゲームと同じく、足場のふちで止まる
    if (this.#careful && standing && !this.#hits(x, this.y - DOWN, z)) return;
    const from = this.y;
    // 落ちている途中では、段差を上れない
    for (let up = 0; up <= (this.#fall > 0 ? 0 : this.#careful ? LOW_STEP : STEP); up += 0.125) {
      if (this.#hits(x, this.y + up, z)) continue;
      [this.x, this.y, this.z] = [x, this.y + up, z];
      if (standing && this.#hits(x, this.y - DOWN, z)) this.#land();
      // 足はすぐに段の上へ移し、目はもとの高さから追いかける
      this.#lag += from - this.y;
      return;
    }
  }

  /** すぐ下の床まで下ろす */
  #land() {
    while (this.y > 0 && !this.#hits(this.x, this.y - FLOOR, this.z)) this.y -= FLOOR;
  }

  /** 目を、足の上のもとの高さへ近づける。hurry: 段差で追いつく速さの倍率。動いたら true */
  settle(dt: number, hurry = 1): boolean {
    const goal = this.#low ? LOW_EYE : EYE;
    if (this.#lag === 0 && this.#speed === 0 && this.#height === goal) return false;
    // しゃがむときは、ゲームと同じく、0.05 秒ごとに残りの半分だけ動く
    this.#height = goal + (this.#height - goal) * 0.5 ** (dt / 0.05);
    if (Math.abs(this.#height - goal) < 0.001) this.#height = goal;
    // 行きすぎずに止まる、いちばん早いばね
    const time = dt * hurry;
    const pull = this.#speed + CATCH_UP * this.#lag;
    const rest = Math.exp(-CATCH_UP * time);
    this.#lag = (this.#lag + pull * time) * rest;
    this.#speed = (this.#speed - CATCH_UP * pull * time) * rest;
    // 下りるときは目が上に残るので、天井に入らないようにする
    while (this.#lag > 0 && this.solid(this.x, this.eye + 0.1, this.z)) this.#lag = Math.max(0, this.#lag - 0.05);
    if (Math.abs(this.#lag) < 0.001 && Math.abs(this.#speed) < 0.01) this.#lag = this.#speed = 0;
    return true;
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
        this.#land();
        break;
      }
      this.y -= STRIDE;
    }
    return true;
  }
}
