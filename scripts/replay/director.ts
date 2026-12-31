// 自動カメラ。録画なので先の動きまで分かっている。見せ場 (タッチ・追いかけ・ニアミス) に合わせてカットを割り、
// カットごとにたくさんのカメラの位置を試して、いちばんよく見えるところを選ぶ。
// 数値は、第1回の動画 (video-1.json) のカットの長さや、人までの距離を目安にしている
import { map2, map3 } from "../../src/lib/tuple.ts";
import type { Change } from "../../src/replay/changes.ts";
import type { Match, Pane, Replay, Shot, Team } from "../../src/replay/data.ts";
import type { World } from "../../src/replay/world.ts";
import type { huntsOf } from "./score.ts";
import type { Sight } from "./sight.ts";

const TPS = 20;
const RAD = Math.PI / 180;
/** 動きを調べる間隔 [tick] */
const STEP = 10;
/** カメラの位置を書き出す間隔 [tick] */
const KEY = 2;
const FOV = 65;
const ASPECT = 16 / 9;
/** 1 カットの長さの範囲 [tick] */
const SHORTEST = 50;
const LENGTHS: ReadonlyArray<number> = [50, 70, 90, 120, 160, 210];
/** カットの長さが同じにならないようにつける、長短の変化 */
const RHYTHM: ReadonlyArray<number> = [1, 0.75, 1.5, 0.85, 1.2, 0.7, 1.7];
/** 発見の音に合わせて、見つかった人へ寄る長さ [tick] と、寄ったあとの背の高さ (画面の高さに対する割合) */
const SNAP = 6;
const CLOSE = 0.48;
/** 鬼と隠れている人を、1 つの場面として見せる距離 [ブロック] */
const AROUND = 24;
/** 引きの絵を挟む間隔 [tick] */
const MAP_EVERY = 45 * TPS;
/** 体の中心と頭の高さ */
const CHEST = 1;
const HEAD = 1.6;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const turn = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/** なめらかにした動き */
interface Path {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** 進んでいる向き (止まっているときは、最後に進んだ向き) */
  hx: Float32Array;
  hz: Float32Array;
  /** 1 秒に進む長さ */
  speed: Float32Array;
  /** 途切れずに映っている区間の番号。0 は映っていない */
  run: Uint16Array;
}

/** 区間ごとに、前後 radius の平均を 3 回とる */
const blur = (values: Float32Array, run: Uint16Array, radius: number) => {
  let from = values;
  for (let pass = 0; pass < 3; pass++) {
    const to = new Float32Array(from.length);
    for (let a = 0; a < from.length; ) {
      let b = a + 1;
      while (b < from.length && run[b] === run[a]) b++;
      const at = (i: number) => from[clamp(i, a, b - 1)]!;
      let sum = 0;
      for (let i = a - radius; i <= a + radius; i++) sum += at(i);
      for (let i = a; i < b; i++) {
        to[i] = sum / (radius * 2 + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
      a = b;
    }
    from = to;
  }
  return from;
};

const pathOf = ({ x, y, z, yaw, flags }: Replay["tracks"][number]): Path => {
  const n = x.length;
  const run = new Uint16Array(n);
  for (let i = 0, id = 0, on = false; i < n; i++) {
    const now = (flags[i]! & 1) !== 0;
    // 瞬間移動の前後はつながない
    if (now && (!on || Math.abs(x[i]! - x[i - 1]!) + Math.abs(y[i]! - y[i - 1]!) + Math.abs(z[i]! - z[i - 1]!) > 8)) id++;
    run[i] = now ? id : 0;
    on = now;
  }
  const p = { x: blur(x, run, 4), y: blur(y, run, 6), z: blur(z, run, 4) };
  const [hx, hz, speed] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  let [ux, uz] = [-Math.sin(yaw[0]! * RAD), Math.cos(yaw[0]! * RAD)];
  for (let i = 0; i < n; i++) {
    const [a, b] = [Math.max(0, i - 5), Math.min(n - 1, i + 5)];
    if (run[a] === run[b] && run[i] !== 0) {
      const [dx, dz] = [p.x[b]! - p.x[a]!, p.z[b]! - p.z[a]!];
      const d = Math.hypot(dx, dz);
      speed[i] = (Math.hypot(d, p.y[b]! - p.y[a]!) / (b - a)) * TPS;
      if (d > 0.5) [ux, uz] = [dx / d, dz / d];
    }
    if (i > 0 && run[i] !== run[i - 1]) [ux, uz] = [-Math.sin(yaw[i]! * RAD), Math.cos(yaw[i]! * RAD)];
    [hx[i], hz[i]] = [ux, uz];
  }
  return { ...p, hx: blur(hx, run, 10), hz: blur(hz, run, 10), speed, run };
};

type Point = [x: number, y: number, z: number];
type Kind = "fix" | "zoom" | "follow" | "chase" | "top" | "eye" | "wide" | "map" | "lamp";
/** カメラの置き方 */
interface Rig {
  kind: Kind;
  fov: number;
  /** 置いたままのカメラ (fix, zoom) の位置 */
  at?: Point;
  /** ついていくカメラ (follow, chase, top) の、人から見た向きと距離。chase の yaw は進む向きから数える */
  yaw: number;
  pitch: number;
  distance: number;
  /** その人の目線 (eye) */
  eye?: number;
  /** その人のいるところに置くので、体を消す */
  hide?: number;
  /** この人だけを画面の中心にする */
  focus?: number;
}
interface Take {
  rig: Rig;
  score: number;
  /** 見えていた割合 */
  seen: number;
  /** 2 人目が、壁に隠れていた割合 */
  hidden: number;
  /** まんなかの時刻に、カメラが向いている yaw */
  bearing: number;
  keys: ReadonlyArray<ReadonlyArray<number>>;
}
/** これから撮るもの */
interface Subject {
  who: ReadonlyArray<number>;
  /** ここがいちばん大事な時刻 (タッチや発見の瞬間) */
  peak?: number;
  /** 鬼が見つける、少し前から見つけた瞬間まで */
  find?: boolean;
  /** 見つかった人の様子。はじめの人へ、一気に寄る */
  found?: boolean;
  /** 追いかけの途中。逃げている人も中心にしてみる */
  chase?: boolean;
  /** 2 人目は、画面の中にいれば、壁に隠れていてもよい (枠で見せる) */
  through?: boolean;
  /** 穴に飛び込んで得点する瞬間なら、そのチーム */
  goal?: Team;
}

export interface AutoShot extends Shot {
  who: string;
  cast: ReadonlyArray<number>;
  kind: Kind;
  /** 見えていた割合 */
  seen: number;
  /** タッチの瞬間のカットか */
  touch: boolean;
}

export function direct(replay: Replay, world: World, sight: Sight, changes: ReadonlyArray<Change>, hunts: Pick<ReturnType<typeof huntsOf>, "finds" | "chases">): ReadonlyArray<AutoShot> {
  const { data, tracks } = replay;
  const T = data.ticks;
  /** 試合では、だれかを見つけたところではなく、得点を見せる */
  const finds = data.versus ? [] : hunts.finds;
  const paths = tracks.map(pathOf);
  const everyone = data.players.map((_, i) => i);
  const name = (p: number) => data.players[p]!.name;
  const isOni = (p: number, t: number) => data.players[p]!.oni.some(([a, b]) => t >= a && t < b);
  const inGame = (t: number) => data.games.some((g) => t >= g.start && t < g.end);
  const on = (p: number, t: number) => paths[p]!.run[clamp(Math.round(t), 0, T)] !== 0;
  /** その時刻の試合と、その人のチーム (第38回の闘技場) */
  const matchAt = (t: number): Match | undefined => data.versus?.find((m) => t >= m.start && t < m.end);
  const teamOf = (match: Match | undefined, p: number): Team | undefined => (match?.members[0].includes(p) ? 0 : match?.members[1].includes(p) ? 1 : undefined);
  /** a から b まで、途切れずに映っているか */
  const steady = (p: number, a: number, b: number) => {
    const { run } = paths[p]!;
    const id = run[clamp(a, 0, T)]!;
    if (id === 0) return false;
    for (let i = a; i <= Math.min(T, b); i += 2) if (run[i] !== id) return false;
    return true;
  };
  const distance = (p: number, q: number, t: number) => {
    const [a, b, i] = [paths[p]!, paths[q]!, clamp(Math.round(t), 0, T)];
    return Math.hypot(a.x[i]! - b.x[i]!, (a.y[i]! - b.y[i]!) * 1.6, a.z[i]! - b.z[i]!);
  };

  // ---------- 見せ場の点数。STEP ごとに、鬼とほかの人の組と、1 人ずつ
  const steps = Math.floor(T / STEP) + 1;
  const totals = (f: (t: number) => number) => {
    const sum = new Float32Array(steps + 1);
    for (let k = 0; k < steps; k++) sum[k + 1] = sum[k]! + f(k * STEP);
    return sum;
  };
  const average = (sum: Float32Array, a: number, b: number) => {
    const [i, j] = [clamp(Math.floor(a / STEP), 0, steps - 1), clamp(Math.ceil(b / STEP), 1, steps)];
    return (sum[j]! - sum[i]!) / Math.max(1, j - i);
  };
  const oniNow = everyone.map((p) => Uint8Array.from({ length: steps }, (_, k) => Number(on(p, k * STEP) && isOni(p, k * STEP))));
  /** 試合のあいだは、相手のチームの人とだけ競り合う */
  const opposed = (p: number, q: number, t: number) => {
    const [a, b] = [p, q].map((e) => teamOf(matchAt(t), e));
    return a !== undefined && b !== undefined && a !== b && on(p, t) && on(q, t);
  };
  /** 飛び込んだところは、相手の陣地の穴。近づくほど見せ場になる */
  const holes = ([0, 1] as const).map((team) => {
    const places = (data.versus ?? []).flatMap((m) => m.goals.filter((g) => g.team === team && g.by.length > 0).map(({ by, jump }) => [paths[by[0]!]!.x[jump]!, paths[by[0]!]!.z[jump]!] as const));
    return map2([0, 1], (k) => places.reduce((sum, e) => sum + e[k]!, 0) / Math.max(1, places.length));
  });
  /** 鬼の印のない回 (第5回と第38回) では、だれとだれが近づいても見せ場とみなす */
  const free = !data.players.some((p) => p.oni.length > 0);
  const facing = (p: number, q: number, k: number) => (free && matchAt(k * STEP) ? opposed(p, q, k * STEP) : free ? on(p, k * STEP) : oniNow[p]![k]! > 0 && !oniNow[q]![k]) && on(q, k * STEP);
  const pairs: { oni: number; other: number; heat: Float32Array; seen: Float32Array }[] = [];
  for (const oni of everyone) {
    if (!free && !oniNow[oni]!.includes(1)) continue;
    for (const other of everyone) {
      if (free ? other <= oni : other === oni) continue;
      const [a, b] = [paths[oni]!, paths[other]!];
      /** 鬼が見つけた瞬間の前後は、遠くても見せ場になる */
      const found = finds.filter(([, o, p]) => o === oni && p === other).map(([t]) => t);
      let any = false;
      const seen = totals((t) => {
        if (!facing(oni, other, t / STEP) || distance(oni, other, t) > 22) return 0;
        return sight.clear(a.x[t]!, a.y[t]! + HEAD, a.z[t]!, b.x[t]!, b.y[t]! + CHEST, b.z[t]!) ? 1 : 0;
      });
      const heat = totals((t) => {
        const k = t / STEP;
        if (!facing(oni, other, k) || (!free && !inGame(t))) return 0;
        const near = clamp(1 - distance(oni, other, t) / 20, 0, 1);
        const spotted = found.some((f) => t >= f - 20 && t < f + 60);
        if (near === 0 && !spotted) return 0;
        any = true;
        if (spotted) return Math.max(near, 0.45) + 0.55;
        // 壁ごしに近づかれているときも、近ければ見せ場になる
        return seen[k + 1]! > seen[k]! ? near + 0.2 + Math.min(0.3, b.speed[t]! / 18) : near * near * 0.9;
      });
      if (any) pairs.push({ oni, other, heat, seen });
    }
  }
  const alone = everyone.map((p) =>
    totals((t) => {
      if (!on(p, t)) return 0;
      const moving = Math.min(1, paths[p]!.speed[t]! / 5);
      const match = matchAt(t);
      if (match) {
        const team = teamOf(match, p);
        // 見ているだけの人は、試合のあいだは写さない
        if (team === undefined) return 0;
        const [x, z] = holes[team]!;
        return 0.2 + moving * 0.2 + 0.4 * clamp(1 - Math.hypot(paths[p]!.x[t]! - x, paths[p]!.z[t]! - z) / 16, 0, 1);
      }
      return oniNow[p]![t / STEP] ? 0.3 + moving * 0.15 : 0.14 + moving * 0.16;
    }),
  );

  // ---------- 追いかけ。同じ 2 人の、すぐ続くものはつなげる
  const chases: { a: number; b: number; who: [number, number]; touched: boolean }[] = [];
  for (const [a, b, oni, other] of data.versus ? [] : hunts.chases) {
    const last = chases.findLast((c) => c.who[0] === oni && c.who[1] === other);
    if (last && a - last.b < 3 * TPS) last.b = Math.max(last.b, b);
    else chases.push({ a, b, who: [oni, other], touched: false });
  }
  for (const c of chases) c.touched = changes.some((e) => e.to === c.who[1] && e.at > c.a && e.at < c.b + 5 * TPS);

  // ---------- カメラを試して点数をつける
  /** 写すものの中心。2 人が離れすぎているときは、はじめの人に寄せる */
  const center = ({ who, goal, peak }: Subject, t: number, focus?: number): Point => {
    // 穴に飛び込んだあとは、落ちていく先を追わずに、飛び込んだところを見続ける
    const i = clamp(Math.round(goal === undefined ? t : Math.min(t, peak! + 9)), 0, T);
    if (focus !== undefined) return [paths[focus]!.x[i]!, paths[focus]!.y[i]! + CHEST, paths[focus]!.z[i]!];
    let [x, y, z, w] = [0, 0, 0, 0];
    who.forEach((p, n) => {
      const q = paths[p]!;
      const weight = n === 0 ? 1 : clamp(1.6 - distance(who[0]!, p, i) / 16, 0, 1);
      x += q.x[i]! * weight;
      y += (q.y[i]! + CHEST) * weight;
      z += q.z[i]! * weight;
      w += weight;
    });
    return [x / w, y / w, z / w];
  };
  const offset = (yaw: number, pitch: number): Point => {
    const c = Math.cos(pitch * RAD);
    return [Math.sin(yaw * RAD) * c, Math.sin(pitch * RAD), Math.cos(yaw * RAD) * c];
  };
  const direction = (rig: Rig, { who }: Subject, t: number) => {
    if (rig.kind !== "chase") return offset(rig.yaw, rig.pitch);
    const { hx, hz } = paths[rig.focus ?? who[0]!]!;
    const i = clamp(Math.round(t), 0, T);
    return offset(Math.atan2(hx[i]!, hz[i]!) / RAD + rig.yaw, rig.pitch);
  };
  /** ついていくカメラの、壁に当たらない距離。前後の時刻も見て、急に近づかないようにする */
  const distances = (rig: Rig, subject: Subject, times: ReadonlyArray<number>, centers: ReadonlyArray<Point>) => {
    const free = times.map((t, i) => Math.max(0, sight.reach(...centers[i]!, ...direction(rig, subject, t), rig.distance + 0.7) - 0.7));
    const low = free.map((_, i) => Math.min(...free.slice(Math.max(0, i - 1), i + 2)));
    return low.map((v, i) => (v + (low[i - 1] ?? v) + (low[i + 1] ?? v)) / 3);
  };
  /** カメラの位置と、写す中心から、[時刻, x, y, z, yaw, pitch] を作る */
  const keyOf = (t: number, [x, y, z]: Point, c: Point, before?: number): number[] => {
    const [dx, dy, dz] = [c[0] - x, c[1] - y, c[2] - z];
    const yaw = Math.atan2(-dx, dz) / RAD;
    // 180 度をまたいでも、向きの数がとばないようにする
    return [t, x, y, z, before === undefined ? yaw : before + turn(yaw - before), -Math.atan2(dy, Math.hypot(dx, dz)) / RAD];
  };
  const from = (c: Point, d: Point, r: number): Point => [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r];

  /** その人の目線の動き。首を振る速さは、少しだけゆるめる */
  const eyeKeys = (p: number, times: ReadonlyArray<number>): ReadonlyArray<number[]> => {
    const { yaw, pitch, flags } = tracks[p]!;
    const q = paths[p]!;
    const mean = (values: Float32Array, t: number, base: number) => {
      let sum = 0;
      for (let d = -4; d <= 4; d++) sum += turn(values[clamp(Math.round(t) + d, 0, T)]! - base);
      return base + sum / 9;
    };
    const keys: number[][] = [];
    for (const t of times) {
      const i = clamp(Math.round(t), 0, T);
      let height = 0;
      for (let d = -4; d <= 4; d++) {
        const f = flags[clamp(i + d, 0, T)]!;
        height += (f & 4 ? 0.4 : f & 2 ? 1.27 : 1.62) / 9;
      }
      const direction = mean(yaw, t, yaw[i]!);
      const before = keys.at(-1)?.[4];
      keys.push([t, q.x[i]!, q.y[i]! + height, q.z[i]!, before === undefined ? direction : before + turn(direction - before), mean(pitch, t, pitch[i]!)]);
    }
    return keys;
  };

  /** 調べる体の場所 [右へのずれ, 高さ, 重み] */
  const ROUGH = [[0, HEAD, 0.6], [0, CHEST, 0.4]] as const;
  const FINE = [[0, HEAD, 0.35], [0, CHEST, 0.25], [0.28, 1.25, 0.15], [-0.28, 1.25, 0.15], [0, 0.4, 0.1]] as const;
  /** カメラの動きに点数をつける */
  const judge = ({ who, peak, find, found, through }: Subject, rig: Rig, keys: ReadonlyArray<ReadonlyArray<number>>, points: typeof ROUGH | typeof FINE, still: boolean): Take | undefined => {
    const wide = Math.tan((rig.fov * RAD) / 2);
    const start = keys[0]![0]!;
    let [seen, weights, size, wall, face, swing, crowd, empty, hidden] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    /** 主役が見えていた割合と、through のときに相手が画面に入っていた割合 */
    let [lead, inside] = [0, 0];
    for (const [i, key] of keys.entries()) {
      const [t, x, y, z, yaw, pitch] = key;
      const [sin, cos, flat, down] = [Math.sin(yaw * RAD), Math.cos(yaw * RAD), Math.cos(pitch * RAD), Math.sin(pitch * RAD)];
      const [fx, fy, fz] = [-sin * flat, -down, cos * flat];
      // 画面の右と上
      const [rx, rz] = [-cos, -sin];
      const [ux, uy, uz] = [-sin * down, flat, cos * down];
      const weight = peak !== undefined && Math.abs(t - peak) <= 20 ? 4 : 1;
      // 寄ったあとは、画面に入る範囲が狭い
      const zoom = found && t - start >= SNAP ? Math.tan((snapped(rig.distance) * RAD) / 2) : wide;
      let most = 0;
      who.forEach((p, n) => {
        if (p === rig.eye || p === rig.hide) return;
        // 見つける前は、まだ相手が見えていないのがふつう
        const w = weight * (n === 0 ? 1 : found ? (t - start >= SNAP ? 0 : 0.5) : find ? (t < peak! - 12 ? 0.05 : 0.5) : through ? 0.35 : 0.8);
        weights += w;
        if (!on(p, t)) return;
        const q = paths[p]!;
        const j = clamp(Math.round(t), 0, T);
        const flags = tracks[p]!.flags[j]!;
        const tall = flags & 4 ? 0.35 : flags & 2 ? 0.8 : 1;
        const [X, Y, Z] = [q.x[j]! - x, q.y[j]! - y, q.z[j]! - z];
        const range = Math.hypot(X, Y + CHEST, Z);
        // 近すぎると、体で画面がふさがる
        if (range < (rig.eye === undefined ? 1.8 : 0.6)) return;
        let visible = 0;
        for (const [side, height, share] of points) {
          const [px, py, pz] = [X + rx * side, Y + height * tall, Z + rz * side];
          const depth = px * fx + py * fy + pz * fz;
          if (depth < 0.5 || Math.abs(px * rx + pz * rz) / depth / zoom / ASPECT > 0.9 || Math.abs(px * ux + py * uy + pz * uz) / depth / zoom > 0.9) continue;
          const clear = sight.between(x, y, z, x + px, y + py, z + pz);
          if (through && n > 0) {
            // 隠れていても枠で見えるが、じかに見えるほうがよい
            hidden += (share * (1 - clear)) / keys.length;
            inside += share / keys.length;
            visible += share * (0.8 + 0.2 * clear);
          } else visible += share * clear;
        }
        // 頭の上の名札が、画面の上で切れないようにする
        const tag = Y + 2.1 * tall + 0.4 * Math.max(1, range / 16);
        if ((X * ux + tag * uy + Z * uz) / (X * fx + tag * fy + Z * fz) / zoom > 0.97) visible *= 0.8;
        seen += w * visible;
        // 枠だけで見えていても、だれも写っていないのと同じ
        if (!through || n === 0) most = Math.max(most, visible);
        if (n === 0) lead += visible / keys.length;
        const far = Math.log((range * zoom) / Math.tan((FOV * RAD) / 2) / (n === 0 ? 6 : 8));
        size += w * Math.min(1.5, far > 0 ? far * far : far * far * 1.6) * (found ? 0.2 : through && n > 0 ? 0.25 : 1);
        const facing = tracks[p]!.yaw[j]! * RAD;
        face += w * ((Math.sin(facing) * X - Math.cos(facing) * Z) / Math.max(0.5, Math.hypot(X, Z)));
      });
      if (most < 0.3 && !(find && t < peak! - 12)) empty++;
      // 目の前にだれかがいて、画面がふさがる
      for (const p of rig.eye === undefined ? everyone : []) {
        const q = paths[p]!;
        const j = clamp(Math.round(t), 0, T);
        if (q.run[j] === 0 || p === rig.hide) continue;
        const [X, Y, Z] = [q.x[j]! - x, q.y[j]! + clamp(y - q.y[j]!, 0.2, 1.7) - y, q.z[j]! - z];
        const near = Math.hypot(X, Y, Z);
        const depth = X * fx + Y * fy + Z * fz;
        if (near < 2.4 && depth > near * 0.3) crowd += weight * (near < 1.5 ? 1 : 0.35);
        // 寄った先で、手前にいる別の人のほうが目立たないようにする
        else if (found && !who.includes(p) && depth > 0.5 && depth < rig.distance && Math.abs(X * rx + Z * rz) / depth / zoom / ASPECT < 0.5) crowd += weight * 0.6;
      }
      // 半分まで見て、あまり見えていなければ、あきらめる
      if (points === ROUGH && i === keys.length >> 1 && peak === undefined && seen < weights * 0.5) return undefined;
      // 画面の端のほうが、すぐ手前の壁でふさがっていないか
      if (i % 2 === 0) {
        for (const [sx, sy] of [[-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.6]] as const) {
          const [dx, dy, dz] = [fx + rx * sx * zoom * ASPECT + ux * sy * zoom, fy + uy * sy * zoom, fz + rz * sx * zoom * ASPECT + uz * sy * zoom];
          const l = Math.hypot(dx, dy, dz);
          if (sight.reach(x, y, z, dx / l, dy / l, dz / l, 1.6) < 1.6) wall += 0.5;
        }
      }
      const last = keys[i - 1];
      // 1 秒に 35 度より速く振らない
      if (last) swing += Math.max(0, Math.hypot(turn(yaw - last[4]!) * flat, pitch - last[5]!) - ((t - last[0]!) / TPS) * 35);
    }
    const ratio = seen / weights;
    // 「近くにだれがいる」と見せるのだから、相手が画面の外にいては意味がない
    if (through && (inside < 0.75 || lead < 0.6)) return undefined;
    const { kind } = rig;
    // 高さの好み。真上は、たまに使うと位置関係が分かりやすい
    const height = kind === "top" ? 0.16 : kind === "eye" ? 0.25 : rig.pitch > 35 ? (rig.pitch - 35) / 250 : rig.pitch < 8 ? 0.05 : 0;
    // 動いている人は追いかけ、止まっている人は置いたカメラでじっくり見せる
    const style = still ? (rig.at ? 0.12 : 0) : kind === "chase" ? 0.06 : 0;
    const seconds = (keys.at(-1)![0]! - keys[0]![0]!) / TPS;
    const score = 2.2 * ratio - 0.3 * (size / weights) - 0.9 * (wall / keys.length) - 1.2 * (crowd / weights) - 0.9 * (empty / keys.length) + (found ? 0.5 : 0.14) * (face / weights) - 0.012 * (swing / seconds) - height + style - (through || who.length === 1 ? 1.5 * Math.max(0, 0.85 - lead) : 0);
    return { rig, score, seen: ratio, hidden, bearing: keys[keys.length >> 1]![4]!, keys };
  };

  /** 見つかった人へ寄ったあとの、縦の画角 */
  const snapped = (range: number) => clamp((2 * Math.atan(1.8 / 2 / (CLOSE * range))) / RAD, 12, 58);

  /** 前のカットと似た絵や、向きが急に入れ替わる絵を避ける */
  let previous: { who: ReadonlyArray<number>; take: Take } | undefined;
  /** これまでに使った構図 */
  const used: { who: number; bearing: number; distance: number }[] = [];
  const recent: Kind[] = [];
  const connect = (subject: Subject, take: Take) => {
    let cost = 0;
    if (previous) {
      const same = subject.who.filter((p) => previous!.who.includes(p)).length;
      const gap = Math.abs(turn(take.bearing - previous.take.bearing));
      if (same > 0) {
        // 同じ人を続けて写すときは、向きか大きさをはっきり変える (30 度の決まり)
        if (gap < 30 && Math.abs(Math.log(take.rig.distance / previous.take.rig.distance)) < 0.5) cost += 0.5;
        // 2 人の左右が入れ替わると、位置関係が分からなくなる
        if (same > 1 && gap > 120) cost += 0.25;
      }
    }
    // 同じ人を、同じような向きと大きさで何度も写さない
    for (const u of used.slice(-14)) {
      if (u.who === subject.who[0] && Math.abs(turn(take.bearing - u.bearing)) < 35 && Math.abs(Math.log(take.rig.distance / u.distance)) < 0.45) cost += 0.22;
    }
    recent.slice(-4).forEach((kind, i, list) => {
      if (kind === take.rig.kind) cost += 0.05 + (i === list.length - 1 ? 0.04 : 0);
    });
    if (take.rig.kind === "top" && recent.slice(-9).includes("top")) cost += 0.5;
    if (take.rig.kind === "eye" && recent.slice(-8).includes("eye")) cost += 0.4;
    if (take.rig.kind === "zoom" && recent.slice(-6).includes("zoom")) cost += 0.3;
    return cost;
  };

  /** 決めた置き方で、カメラの動きを書き出す */
  const write = (rig: Rig, subject: Subject, a: number, b: number, still: boolean): ReadonlyArray<number[]> => {
    const n = Math.ceil((b - a) / KEY) + 1;
    const times = Array.from({ length: n }, (_, i) => Math.min(b, a + i * KEY));
    if (rig.eye !== undefined) return eyeKeys(rig.eye, times);
    const whole = new Uint16Array(n).fill(1);
    const smooth = (f: (i: number) => number, radius: number) => blur(Float32Array.from({ length: n }, (_, i) => f(i)), whole, radius);
    const raw = times.map((t) => center(subject, t + 5, rig.focus));
    const [cx, cy, cz] = map3([0, 1, 2], (k) => smooth((i) => raw[i]![k]!, rig.at ? 4 : 2));
    let reach: Float32Array | undefined;
    if (!rig.at) {
      const every = STEP / KEY;
      const coarse = times.filter((_, i) => i % every === 0);
      const range = distances(rig, subject, coarse, raw.filter((_, i) => i % every === 0));
      reach = smooth((i) => {
        const k = Math.floor(i / every);
        const next = range[Math.min(range.length - 1, k + 1)]!;
        return range[k]! + (next - range[k]!) * ((i % every) / every);
      }, 2);
    }
    const keys: number[][] = [];
    for (const [i, t] of times.entries()) {
      const c: Point = [cx[i]!, cy[i]!, cz[i]!];
      let eye: Point;
      if (rig.at) {
        // 動きのない場面は、ゆっくり寄っていく
        const f = still ? 0.12 - 0.22 * ((t - a) / (b - a)) : 0;
        eye = [rig.at[0] + (rig.at[0] - c[0]) * f, rig.at[1] + (rig.at[1] - c[1]) * f, rig.at[2] + (rig.at[2] - c[2]) * f];
      } else eye = from(c, direction(rig, subject, t), reach![i]!);
      keys.push(keyOf(t, eye, c, keys.at(-1)?.[4]));
    }
    return keys;
  };

  /** ほとんど動かない場面か */
  const isStill = (centers: ReadonlyArray<Point>) => {
    const m = centers[centers.length >> 1]!;
    return centers.every((c) => Math.hypot(c[0] - m[0], c[1] - m[1], c[2] - m[2]) < 1.5);
  };

  /** a から b までをいちばんよく写せるカメラを選ぶ */
  const shoot = (subject: Subject, a: number, b: number): Take | undefined => {
    const { who, peak, find, found, chase } = subject;
    const n = Math.min(8, Math.ceil((b - a) / STEP) + 1);
    const times = Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
    /** 全員が入る距離 */
    const wide = Math.max(0, ...who.slice(1).map((p) => Math.max(...times.map((t) => Math.min(18, distance(who[0]!, p, t))))));
    const ranges = (list: ReadonlyArray<number>) => (wide > 5 ? list.map((d) => d + (wide - 5) * 0.55) : list);

    // まず、粗く全部試す
    const takes: Take[] = [];
    const judged = (rig: Rig, keys: ReadonlyArray<number[]>, still: boolean) => {
      const take = judge(subject, rig, keys, ROUGH, still);
      if (!take) return;
      take.score -= connect(subject, take);
      takes.push(take);
    };
    // タッチのところは狭いことが多いので、どちらかだけを中心にした置き方も試す
    for (const focus of found ? [who[0]!] : chase ? [undefined, who[1]!] : peak === undefined ? [undefined] : [undefined, ...who]) {
      const centers = times.map((t) => center(subject, t + 5, focus));
      const still = isStill(centers);
      const attempt = (rig: Rig) => {
        const reach = rig.at ? undefined : distances(rig, subject, times, centers);
        const keys: number[][] = [];
        times.forEach((t, i) => keys.push(keyOf(t, rig.at ?? from(centers[i]!, direction(rig, subject, t), reach![i]!), centers[i]!, keys.at(-1)?.[4])));
        judged(rig, keys, still);
      };
      // 置いたままのカメラ。人のそばの、空いているところ
      const spots = still ? [centers[n >> 1]!] : [centers[Math.floor(n * 0.3)]!, centers[Math.floor(n * 0.75)]!];
      // 得点するところは、穴のそばにも置いてみる
      if (subject.goal !== undefined) spots.push(center(subject, peak! + 9));
      for (const c of spots) {
        for (const pitch of [3, 16, 30, 48]) {
          for (let yaw = pitch * 1.3; yaw < 360; yaw += 24) {
            const d = offset(yaw, pitch);
            const list = found ? [2.6, 4, 6, 9] : [...ranges(still ? [3.2, 5, 7.5] : [3.4, 5, 8, 12]), 19];
            const free = sight.reach(...c, ...d, list.at(-1)! * 1.15);
            for (const r of list) {
              if (free < r * 1.15) break;
              const at = from(c, d, r);
              // 遠くからは、望遠で写す
              if (sight.roomy(...at)) attempt({ kind: r === 19 ? "zoom" : "fix", fov: r === 19 ? 38 : FOV, at, yaw, pitch, distance: r === 19 ? 9 : r, focus });
            }
          }
        }
      }
      if (!still) {
        for (const pitch of [12, 26, 42, 62]) {
          for (let yaw = pitch; yaw < 360; yaw += 30) for (const r of found ? [4.5, 7.5] : ranges([3, 4.5, 7.5])) attempt({ kind: "follow", fov: FOV, yaw, pitch, distance: r, focus });
          // 背中側・正面・ななめから、向きを変えながらついていく
          for (const yaw of [180, 150, -150, 0, 35, -35]) attempt({ kind: "chase", fov: FOV, yaw, pitch, distance: found ? 6 : Math.max(4.2, wide * 0.5 + 3), focus });
        }
      }
      if (found) {
        // 見つけた鬼のいるところから。鬼からは見えているので、狭いところでも写せる
        const [, x, y, z] = eyeKeys(who[1]!, [a])[0]!;
        const at: Point = [x!, y!, z!];
        const c = centers[0]!;
        const [dx, dy, dz] = [at[0] - c[0], at[1] - c[1], at[2] - c[2]];
        const range = Math.hypot(dx, dy, dz);
        if (range > 2.4) attempt({ kind: "zoom", fov: FOV, at, yaw: Math.atan2(dx, dz) / RAD, pitch: Math.asin(dy / range) / RAD, distance: range, focus, hide: who[1]! });
      } else for (const r of ranges([7, 11])) attempt({ kind: "top", fov: FOV, yaw: Math.round(a / 7) % 360, pitch: 84, distance: r, focus });
    }
    // 見つける瞬間は、鬼の目線で
    if (who.length === 2 && !found && !subject.through) for (const eye of find ? [who[0]!] : who) judged({ kind: "eye", fov: 70, yaw: 0, pitch: 0, distance: 1, eye }, eyeKeys(eye, times), false);

    // よさそうなものだけ、書き出す動きのとおりに細かく調べる
    let best: Take | undefined;
    for (const { rig } of takes.sort((p, q) => q.score - p.score).slice(0, peak === undefined ? 7 : 16)) {
      const still = isStill(times.map((t) => center(subject, t + 5, rig.focus)));
      const keys = write(rig, subject, a, b, still);
      const take = judge(subject, rig, keys.filter((_, i) => i % 3 === 0 || i === keys.length - 1), FINE, still);
      if (!take) continue;
      take.score -= connect(subject, take) + (rig.eye !== undefined ? 0 : keys.filter(([, x, y, z]) => !sight.roomy(x!, y!, z!, 0.12)).length / keys.length) * 2;
      take.keys = keys;
      if (!best || take.score > best.score) best = take;
    }
    return best;
  };

  // ---------- カットを割る
  const caption = ({ who, peak, find, found, goal, through }: Subject, a: number, b: number) => {
    // 鬼を先に書く
    const ordered = found || (through && !isOni(who[0]!, a)) ? who.toReversed() : who;
    const p = ordered[0]!;
    const q: number | undefined = ordered[1];
    const match = matchAt((a + b) / 2);
    const side = (e: number) => ["赤 ", "青 "][teamOf(match, e) ?? 2] ?? "";
    if (goal !== undefined) return `${["赤", "青"][goal]} ${who.map(name).join("、")} が得点`;
    if (match && who.length < 3) return who.map((e) => `${side(e)}${name(e)}`).join(" と ");
    if (who.length > 2) return `${who.slice(0, 3).map(name).join("、")}${who.length > 3 ? " ほか" : ""}`;
    if (q === undefined) return `${isOni(p, (a + b) / 2) ? "鬼 " : ""}${name(p)}`;
    if (free) return `${name(p)} と ${name(q)}`;
    if (find || found) return `鬼 ${name(p)} が ${name(q)} を発見`;
    if (through) return distance(p, q, a) - distance(p, q, b) > 3 ? `鬼 ${name(p)} が ${name(q)} に近づく` : `鬼 ${name(p)} の近くに ${name(q)}`;
    if (peak !== undefined) return `鬼 ${name(p)} が ${name(q)} をタッチ`;
    const seen = pairs.find((e) => e.oni === p && e.other === q)?.seen;
    const chased = seen && average(seen, a, b) > 0.4 && paths[q]!.speed[clamp((a + b) >> 1, 0, T)]! > 2;
    return chased ? `鬼 ${name(p)} が ${name(q)} を追う` : `鬼 ${name(p)} の近くに ${name(q)}`;
  };
  const shots: AutoShot[] = [];
  /** 最後に写した時刻 */
  const shownAt = everyone.map(() => 0);
  const add = (subject: Subject, take: Take, a: number, b: number) => {
    const zoom: Pane["zoom"] = subject.found ? [a, a + SNAP, Math.round(snapped(take.rig.distance))] : undefined;
    // 鬼の近さが分かるように、壁に隠れているほうを枠で見せる
    const glow = subject.through && take.hidden > 0.35;
    shots.push({ a, b, panes: [{ lens: [take.rig.fov, 0, 0], keys: take.keys, ...(zoom ? { zoom } : {}) }], who: caption(subject, a, b), cast: subject.who, ...(glow ? { glow } : {}), ...((take.rig.eye ?? take.rig.hide) === undefined ? {} : { eye: take.rig.eye ?? take.rig.hide }), kind: take.rig.kind, seen: take.seen, touch: subject.peak !== undefined && !subject.find && !subject.found });
    for (const p of subject.who) shownAt[p] = b;
    previous = { who: subject.who, take };
    used.push({ who: subject.who[0]!, bearing: take.bearing, distance: take.rig.distance });
    recent.push(take.rig.kind);
  };

  /** 必ず写すところ: タッチや発見の前後 */
  const touches: { a: number; b: number; who: ReadonlyArray<number>; peak?: number; find?: boolean; found?: boolean; goal?: Team; /** 会場の得点のライトが点くところ */ lamp?: Match["lamps"][number]; count?: number }[] = [];
  for (const { at, by, to } of changes) {
    // 増やし鬼では、鬼をやめる人がいない。そのとき近くにいた鬼がタッチしたことにする
    const from = by >= 0 ? by : everyone.filter((p) => p !== to && isOni(p, at - 20) && on(p, at)).sort((p, q) => distance(p, to, at) - distance(q, to, at)).find((p) => distance(p, to, at) < 8);
    if (from === undefined || !on(to, at) || !on(from, at)) continue;
    // 頭の印が変わるのはタッチのあとなので、いちばん近づいた時刻を探す
    let peak = at;
    let nearest = Number.POSITIVE_INFINITY;
    for (let t = Math.max(0, at - 100); t <= Math.min(T, at + 20); t += 2) {
      if (!on(from, t) || !on(to, t)) continue;
      const d = distance(from, to, t) + Math.abs(t - at) * 0.02;
      if (d < nearest) [nearest, peak] = [d, t];
    }
    let a = peak - 40;
    while (a > peak - 110 && distance(from, to, a - 5) < 15) a -= 5;
    const before = touches.at(-1);
    if (before && a < before.b) a = before.b;
    a = Math.max(0, a);
    const b = Math.min(T, Math.max(peak, Math.min(at, peak + 30)) + 35);
    if (b - a >= 30) touches.push({ a, b, who: [from, to], peak });
  }

  // 鬼が見つけた瞬間も必ず写す。見つけるまでは鬼の側から見せ、発見の音と同時に、見つかった人へ一気に寄る
  for (const [at, oni, other] of finds) {
    const a = Math.max(0, at - 40);
    const over = touches.filter((e) => a < e.b && at + 45 > e.a);
    const [next] = over;
    // 見つけてからタッチするまでに間があるなら、タッチのカットは、見つかった人を見せたあとから始める
    const follows = over.length === 1 && next!.who[0] === oni && next!.who[1] === other && next!.peak! - at >= 45;
    if (over.length > 0 && !follows) continue;
    const b = Math.min(T, follows ? Math.min(at + 45, next!.peak! - 25) : at + 45);
    if (b - at < 20 || !steady(oni, a, b) || !steady(other, a, b)) continue;
    if (follows) next!.a = Math.max(next!.a, b);
    touches.push({ a, b: at, who: [oni, other], peak: at, find: true }, { a: at, b, who: [other, oni], found: true });
  }
  // 試合では、穴に飛び込むところと、続けて得点のライトが点くところを写す
  const goals = (data.versus ?? []).flatMap((m) => m.goals.filter((g) => g.at <= m.end && g.by.length > 0).map((g) => ({ ...g, lamp: m.lamps[g.team], count: m.goals.filter((e) => e.team === g.team && e.at <= g.at).length })));
  let done = 0;
  for (const [i, { at, team, by, jump, lamp, count }] of goals.entries()) {
    const a = Math.max(done, jump - 60);
    // 落ちたあとは穴の縁に隠れるので、その前を見せる
    const b = Math.max(jump + 5, a + 34);
    touches.push({ a, b, who: by, peak: jump - 16, goal: team });
    // すぐ次の得点があるときは、そちらを先に写す
    const until = Math.min(at + 30, (goals[i + 1]?.jump ?? T) - 35);
    if (until - b >= 30) touches.push({ a: b, b: until, who: by, peak: at, goal: team, lamp, count });
    done = Math.max(b, until - b >= 30 ? until : b);
  }
  touches.sort((p, q) => p.a - q.a);

  /** ゲームの始まりは、会場の全体から。屋根のある会場なら、外から建物を写す */
  const opening = (a: number, b: number): boolean => {
    const match = matchAt(b);
    const crowd = everyone.filter((p) => on(p, a) && (!match || teamOf(match, p) !== undefined));
    if (crowd.length === 0) return false;
    // 試合では、向かい合った 2 つのチームのまんなかを見る
    const mid = (f: (p: Path) => Float32Array) => match ? crowd.reduce((sum, p) => sum + f(paths[p]!)[a]!, 0) / crowd.length : crowd.map((p) => f(paths[p]!)[a]!).sort((p, q) => p - q)[crowd.length >> 1]!;
    const c: Point = [mid((p) => p.x), mid((p) => p.y) + CHEST, mid((p) => p.z)];
    let best: { score: number; yaw: number; pitch: number; r: number; seen: number } | undefined;
    for (const pitch of [22, 32, 44]) {
      for (let yaw = 0; yaw < 360; yaw += 20) {
        for (const r of [38, 52, 68]) {
          const d = offset(yaw, pitch);
          const at = from(c, d, r);
          // 切り取った地形の外から見てもよい
          const free = sight.reach(...at, -d[0], -d[1], -d[2], r);
          if (free < r * 0.4) continue;
          const seen = crowd.filter((p) => sight.clear(...at, paths[p]!.x[a]!, paths[p]!.y[a]! + HEAD, paths[p]!.z[a]!)).length / crowd.length;
          const score = seen + (free / r) * 0.6 + r / 120;
          if (!best || score > best.score) best = { score, yaw, pitch, r, seen };
        }
      }
    }
    if (!best) return false;
    const { yaw, pitch, r, seen } = best;
    const keys: number[][] = [];
    for (let i = 0; i <= 20; i++) {
      // ゆっくり回りながら近づく
      keys.push(keyOf(a + ((b - a) * i) / 20, from(c, offset(yaw + (i - 10) * 0.6, pitch), r * (1.02 - i * 0.008)), c, keys.at(-1)?.[4]));
    }
    shots.push({ a, b, panes: [{ lens: [60, 0, 0], keys }], who: "全体", cast: [], kind: "wide", seen, touch: false });
    recent.push("wide");
    previous = undefined;
    return true;
  };

  /** 引きの絵。鬼と、そのまわりに隠れている人たちが、どこにいるかを上から見せる。隠れるときは屋根を外し、それでも見えない人は枠で見せる */
  const mapShot = (who: ReadonlyArray<number>, a: number, b: number, chase = false): boolean => {
    const times: [number, number, number] = [a, (a + b) >> 1, b];
    /** 全員のまんなか */
    const [from0, , to0] = map3(times, (t): Point => {
      const range = (f: (p: Path) => Float32Array) => {
        const v = who.map((p) => f(paths[p]!)[t]!);
        return (Math.min(...v) + Math.max(...v)) / 2;
      };
      return [range((p) => p.x), range((p) => p.y) + CHEST, range((p) => p.z)];
    });
    const at = (k: number) => map3(from0, (v, i) => v + (to0[i]! - v) * k);
    const fov = 55;
    const zoom = Math.tan((fov * RAD) / 2);
    /** 屋根を外す高さ。いちばん上にいる人の頭の少し上 */
    const roof = Math.max(...who.flatMap((p) => times.map((t) => paths[p]!.y[t]!))) + 2.7;
    let best: { score: number; yaw: number; pitch: number; r: number; seen: number; open: boolean } | undefined;
    for (const pitch of [42, 55, 68]) {
      for (let yaw = 0; yaw < 360; yaw += 24) {
        for (const r of [...(chase ? [8, 10] : []), 13, 17, 22, 28, 35, 44]) {
          const eyes = [0, 0.5, 1].map((k) => from(at(k), offset(yaw + (k - 0.5) * 8, pitch), r));
          // 全員が、端によりすぎずに入る、いちばん近いところ
          const fits = times.every((t, n) => {
            const [, x, y, z, turned, down] = keyOf(t, eyes[n]!, at(n / 2));
            const [sin, cos, c, s] = [Math.sin(turned * RAD), Math.cos(turned * RAD), Math.cos(down * RAD), Math.sin(down * RAD)];
            return who.every((p) => {
              const q = paths[p]!;
              const [X, Y, Z] = [q.x[t]! - x, q.y[t]! + CHEST - y, q.z[t]! - z];
              const depth = -X * sin * c - Y * s + Z * cos * c;
              return depth > 1 && Math.abs(X * cos + Z * sin) / depth / zoom / ASPECT < 0.8 && Math.abs(-X * sin * s + Y * c + Z * cos * s) / depth / zoom < 0.72;
            });
          });
          if (!fits) continue;
          if (eyes.every((e) => sight.roomy(...e))) {
            const [ex, ey, ez] = eyes[1]!;
            for (const open of [false, true]) {
              if (open && ey <= roof) continue;
              /** 屋根を外すと、その高さまでは何にもさえぎられない */
              const enter = (x: number, y: number, z: number): Point => {
                const k = open && y < roof ? (ey - roof) / (ey - y) : 0;
                return [ex + (x - ex) * k, ey + (y - ey) * k, ez + (z - ez) * k];
              };
              // 目の前がふさがっているところには置かない
              if (!open && sight.reach(ex, ey, ez, ...map3(offset(yaw, pitch), (v) => -v), r) <= Math.max(5, r * 0.3)) continue;
              const [cx, cy, cz] = at(0.5);
              const middle = sight.clear(...enter(cx, cy, cz), cx, cy, cz) ? 0.2 : 0;
              const seen = who.filter((p) => {
                const q = paths[p]!;
                const [x, y, z] = [q.x[times[1]!]!, q.y[times[1]!]! + HEAD, q.z[times[1]!]!];
                return sight.clear(...enter(x, y, z), x, y, z);
              }).length / who.length;
              const score = seen + middle - (open ? 0.25 : 0) - r / 70 - Math.abs(pitch - 55) / 100;
              if (!best || score > best.score) best = { score, yaw, pitch, r, seen, open };
            }
          }
          break;
        }
      }
    }
    if (!best) return false;
    const { yaw, pitch, r, seen, open } = best;
    const keys: number[][] = [];
    for (let i = 0; i <= 16; i++) {
      const c = at(i / 16);
      // ゆっくり回る
      keys.push(keyOf(a + ((b - a) * i) / 16, from(c, offset(yaw + (i / 16 - 0.5) * 8, pitch), r), c, keys.at(-1)?.[4]));
    }
    const text = chase ? `鬼 ${name(who[0]!)} が ${name(who[1]!)} を追う` : `鬼 ${name(who[0]!)} のまわりに ${who.slice(1, 4).map(name).join("、")}${who.length > 4 ? " ほか" : ""}`;
    shots.push({ a, b, panes: [{ lens: [fov, 0, 0], keys }], who: text, cast: who, glow: true, ...(open ? { clip: Math.round(roof * 10) / 10 } : {}), kind: "map", seen, touch: false });
    recent.push("map");
    previous = undefined;
    return true;
  };

  /** 会場の得点のライトが点くところ。5 つとも入るように、正面の近くに置いたカメラで写す */
  const lampShot = ({ who, goal, lamp, count }: (typeof touches)[number], a: number, b: number): boolean => {
    const [x, y, z] = lamp!;
    // ライトは会場のまんなかを向いている
    const front = Math.sign(data.size[2] / 2 - z);
    let best: { score: number; at: Point } | undefined;
    for (const r of [9, 11, 13, 15]) {
      for (const yaw of [-30, -15, 0, 15, 30]) {
        for (const pitch of [-25, -12, 0, 12, 25]) {
          const d = offset(yaw, pitch);
          const at: Point = [x + d[0] * r, y + d[1] * r, z + d[2] * r * front];
          if (!sight.roomy(...at)) continue;
          const seen = [-6, -3, 0, 3, 6].filter((k) => sight.clear(...at, x + k, y, z + front * 0.7)).length / 5;
          const score = seen * 2 - Math.abs(r - 11) / 20 - Math.abs(yaw) / 200 - Math.abs(pitch + 12) / 200;
          if (!best || score > best.score) best = { score, at };
        }
      }
    }
    if (!best || best.score < 1.2) return false;
    const c: Point = [x, y, z];
    const { at } = best;
    // 点くのに合わせて、少しずつ寄る
    const keys = [0, 1].map((k) => keyOf(k ? b : a, map3(at, (v, i) => v + (c[i]! - v) * 0.14 * k), c));
    shots.push({ a, b, panes: [{ lens: [58, 0, 0], keys }], who: `${["赤", "青"][goal!]}チーム ${count} 点目`, cast: who, kind: "lamp", seen: 1, touch: false });
    recent.push("lamp");
    previous = undefined;
    return true;
  };

  let t = 0;
  /** 最後に引きの絵を見せた時刻と、最後に 2 人以上を写した時刻 */
  let mapped = Number.NEGATIVE_INFINITY;
  let together = 0;
  /** ビューアーの「開始の合図へ」で移るところ */
  const openings = data.games.map((g) => Math.max(0, g.start - 40)).filter((s, i) => data.games[i]!.start >= 0 && s < T);
  while (t < T) {
    // ドアなどを、その時刻の様子にする
    world.sync(t);
    const start = openings.find((s) => s >= t);
    const touch = touches.find((e) => e.b > t + 20);
    let limit = Math.min(T, touch?.a ?? T, start ?? T);
    if (start !== undefined && t === start) {
      openings.splice(openings.indexOf(start), 1);
      const b = Math.min(start + 100, T);
      if (opening(t, b)) t = b;
      continue;
    }
    if (touch?.lamp && t >= touch.a) {
      if (lampShot(touch, t, touch.b)) t = touch.b;
      else touches.splice(touches.indexOf(touch), 1);
      continue;
    }
    if (touch && !touch.lamp && limit === touch.a && limit - t < (touch.found ? 1 : SHORTEST)) {
      const subject: Subject = { who: touch.who, peak: touch.peak, find: touch.find, found: touch.found, goal: touch.goal };
      const take = shoot(subject, t, touch.b);
      // 前半がよく見えないなら、タッチの直前からにして、その前に別のカットを入れる
      const late = touch.peak === undefined || touch.find ? t : touch.peak - 45;
      if (take && take.seen < 0.85 && late - t >= SHORTEST) {
        const short = shoot(subject, late, touch.b);
        if (short && short.score > take.score + 0.1) {
          touch.a = late;
          continue;
        }
      }
      if (take && take.seen > 0.25) {
        add(subject, take, t, touch.b);
        t = touch.b;
        continue;
      }
      limit = touch.b;
    }
    // 近くに集まっている人たちは、まとめて写す (始まる前と終わったあと)
    const options: { subject: Subject; interest: number }[] = [];
    if (!inGame(t + 40)) {
      for (const p of everyone) {
        if (!on(p, t)) continue;
        const near = everyone.filter((q) => q !== p && on(q, t) && distance(p, q, t) < 6).slice(0, 6);
        if (near.length > 1) options.push({ subject: { who: [p, ...near] }, interest: 0.3 + near.length * 0.05 });
      }
    }
    const ahead = t + 100;
    const again = (who: ReadonlyArray<number>) => (previous && who.length === previous.who.length && who.every((p) => previous!.who.includes(p)) ? 1 : 0);
    /** 隠れ鬼の最中か */
    const playing = !data.versus && !free && inGame(t) && inGame(t + 40);
    // 追いかけているあいだは、終わるまでその 2 人から離れない。いくつもあるときは、同じ追いかけを続ける
    const hunted = chases.filter((c) => t >= c.a - 10 && t < c.b - 15 && c.who.every((p) => on(p, t))).map(({ who, touched }) => ({
      subject: { who, chase: true },
      interest: 1.1 + again(who) * 0.3 + (touched ? 0.15 : 0) + clamp(1 - distance(...who, t) / 20, 0, 1) * 0.3,
    }));
    // 壁が多くて 2 人ともは写せないときも、逃げている人を主役にして、鬼を枠で見せて続ける
    const behind = hunted.map(({ subject: { who }, interest }): { subject: Subject; interest: number } => ({ subject: { who: who.toReversed(), through: true }, interest: interest - 0.1 }));
    /** 隠れている人と、いちばん近い鬼 */
    const nearby = playing
      ? everyone.flatMap((p) => {
          if (!on(p, t) || isOni(p, t)) return [];
          const [oni] = everyone.filter((q) => q !== p && on(q, t) && isOni(q, t)).sort((a, b) => distance(a, p, t) - distance(b, p, t));
          if (oni === undefined) return [];
          const [now, later] = [distance(oni, p, t), distance(oni, p, Math.min(T, ahead))];
          return [{ p, oni, near: 1 - Math.min(now, later) / AROUND, closing: clamp((now - later) / 12, 0, 0.3) }];
        })
      : [];
    const close = nearby.filter((c) => c.near > 0);
    if (playing && hunted.length === 0 && t - mapped > (t - together > MAP_EVERY / 2 ? MAP_EVERY / 2 : MAP_EVERY) && limit - t >= 80 && inGame(t - 200)) {
      // ときどき、鬼のまわりにだれがいるかを引いて見せる
      const groups = everyone
        .map((oni) => [oni, ...nearby.filter((c) => c.oni === oni && c.near > -0.8).sort((a, b) => b.near - a.near).slice(0, 5).map((c) => c.p)])
        .filter((who) => who.length > 1 && who.every((p) => steady(p, t, t + 80)))
        .sort((a, b) => b.length - a.length);
      const b = limit - t < 80 + SHORTEST ? limit : t + 80;
      if (groups[0] && b - t <= 110 && mapShot(groups[0], t, b)) {
        mapped = together = t = b;
        continue;
      }
    }
    // 鬼と、その近くに隠れている人を、両方の側から交互に見せる
    for (const { p, oni, near, closing } of close) {
      // 何組もいるなら、しばらく写っていない人のいる組から
      const waited = clamp((t - shownAt[p]!) / TPS / 60, 0, 1) * 0.25;
      for (const who of [[p, oni], [oni, p]]) {
        const same = again(who) * (previous?.who[0] === who[0] ? 0.35 : 0.05);
        options.push({ subject: { who, through: true }, interest: 0.35 + near * 0.55 + closing + waited - same });
      }
    }
    for (const { oni, other, heat } of pairs) {
      if (playing && close.some((c) => c.oni === oni && c.p === other)) continue;
      const h = average(heat, t, ahead);
      if (h > 0.12) options.push({ subject: { who: [oni, other] }, interest: h * 1.1 - again([oni, other]) * (h > 0.6 ? 0.05 : 0.2) });
    }
    for (const p of everyone) {
      if (!on(p, t)) continue;
      // しばらく写っていない人を優先して、みんなの様子を見せる
      const passed = (t - shownAt[p]!) / TPS;
      const rest = clamp(passed / 60, 0, 1) * 0.4 - clamp(1 - passed / 25, 0, 1) * (isOni(p, t) ? 0.15 : 0.3);
      // 鬼から遠くてじっとしている人は、たまにでよい
      const dull = playing && !isOni(p, t) ? 0.12 + clamp(1 - paths[p]!.speed[clamp(t + 40, 0, T)]! / 3, 0, 1) * 0.15 : 0;
      options.push({ subject: { who: [p] }, interest: average(alone[p]!, t, ahead) + rest - dull - again([p]) * 0.15 });
    }
    options.sort((a, b) => b.interest - a.interest);
    // 組ばかりにならないように、1 人の様子も 3 人までは試す
    const singles = options.filter((o) => o.subject.who.length === 1).slice(0, 3);
    const chosen = (o: (typeof options)[number], i: number) => i < 5 || singles.includes(o);
    let best: { subject: Subject; take: Take; b: number; score: number } | undefined;
    for (const { subject, interest } of [...hunted.sort((a, b) => b.interest - a.interest).slice(0, 3), ...behind.sort((a, b) => b.interest - a.interest).slice(0, 2), ...options.filter(chosen)]) {
      // 追いかけをよく写せたら、ほかは試さない
      if (!("chase" in subject) && best?.subject.chase && best.take.seen > 0.5) break;
      // 緊張した場面は短く、静かな場面は少し長く
      const ideal = (interest > 0.7 ? 80 : 110) * RHYTHM[shots.length % RHYTHM.length]!;
      const lengths = LENGTHS.filter((l) => l > ideal * 0.55 && l < ideal * 1.7);
      for (const length of lengths) {
        let b = t + length;
        if (limit - b < SHORTEST) b = limit;
        if (length !== lengths[0] && t + length > limit) break;
        // 途中で瞬間移動したり、見えなくなったりするところまでは続けない
        if (b - t > SHORTEST && !subject.who.every((p) => steady(p, t, b))) break;
        const take = shoot(subject, t, b);
        if (!take) continue;
        const score = interest * 1.3 + take.score - 0.3 * Math.log((b - t) / ideal) ** 2;
        if (!best || score > best.score) best = { subject, take, b, score };
      }
    }
    // 迷路のように、追いかけをどこからも写せないところでは、上から屋根を外して見せる
    const [lost] = hunted;
    if (lost && !(best && lost.subject.who.every((p) => best.subject.who.includes(p))) && shots.at(-1)?.kind !== "map") {
      const { who } = lost.subject;
      const end = Math.max(t + 60, Math.min(t + 140, chases.find((c) => c.who[0] === who[0] && c.who[1] === who[1] && t < c.b)!.b));
      const b = limit - end < SHORTEST ? limit : end;
      if (b - t >= 40 && b - t <= 200 && who.every((p) => steady(p, t, b)) && mapShot(who, t, b, true)) {
        together = t = b;
        continue;
      }
    }
    if (best) {
      add(best.subject, best.take, t, best.b);
      t = best.b;
      if (best.subject.who.length > 1) together = t;
    } else {
      // だれも映っていない時間は、前のカットを続ける
      const b = Math.min(T, t + 40);
      const last = shots.at(-1);
      if (last) last.b = b;
      t = b;
    }
  }
  return shots;
}
