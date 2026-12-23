// リプレイに付ける音の割り振り。鬼が見つけた瞬間、追いかけている時間、角笛の時刻から、場面ごとの曲を決める
import { actionOf } from "../../src/replay/action.ts";
import type { Change } from "../../src/replay/changes.ts";
import type { Replay, Score, Shot } from "../../src/replay/data.ts";
import type { Sight } from "./sight.ts";

const TPS = 20;
const RAD = Math.PI / 180;
/** 調べる間隔 [tick] */
const STEP = 4;
const steps = (seconds: number) => Math.round((seconds * TPS) / STEP);

export type Find = [at: number, oni: number, other: number];
export type Chase = [from: number, to: number, oni: number, other: number];

/** 鬼が、しばらく見えていなかった人を見つけて向かっていったところと、追いかけている時間を探す */
export const huntsOf = ({ data, tracks }: Replay, sight: Sight, changes: readonly Change[]): { finds: Find[]; chases: Chase[] } => {
  const n = Math.floor(data.ticks / STEP) + 1;
  const people = data.players.map((p, i) => {
    const { x, y, z, yaw, pitch, flags } = tracks[i]!;
    const span = (t: number) => p.oni.find(([a, b]) => t >= a && t < b);
    return { x, y, z, yaw, pitch, flags, span, any: p.oni.length > 0 };
  });
  const free = !people.some((p) => p.any);
  const playing = (t: number) => data.games.some((g) => t >= g.start && t < g.end);
  const finds: Find[] = [];
  const chases: Chase[] = [];
  people.forEach((oni, o) => {
    if (!free && !oni.any) return;
    people.forEach((other, p) => {
      if (free ? p <= o : p === o) return;
      /** 1: 見えている, 2: まんなかで見ている, 4: 追いかけている */
      const state = new Uint8Array(n);
      /** 鬼が相手へ近づく速さ [ブロック / 秒] */
      const toward = new Float32Array(n);
      const gap = new Float32Array(n).fill(Number.POSITIVE_INFINITY);
      for (let k = 1; k < n; k++) {
        const t = k * STEP;
        if (!playing(t) || !(oni.flags[t]! & 1) || !(other.flags[t]! & 1) || (!free && (!oni.span(t) || other.span(t)))) continue;
        const [dx, dz] = [other.x[t]! - oni.x[t]!, other.z[t]! - oni.z[t]!];
        const from = oni.y[t]! + (oni.flags[t]! & 4 ? 0.4 : oni.flags[t]! & 2 ? 1.27 : 1.62);
        const low = other.flags[t]! & 4 ? 0.3 : 1;
        const dy = other.y[t]! + low - from;
        const flat = Math.hypot(dx, dz);
        const far = Math.hypot(flat, dy);
        if (far > 32) continue;
        gap[k] = far;
        const h = t - STEP;
        const [vx, vz] = [oni.x[t]! - oni.x[h]!, oni.z[t]! - oni.z[h]!];
        if (flat > 0.3 && Math.hypot(vx, vz) < 6) toward[k] = (((vx * dx + vz * dz) / flat) * TPS) / STEP;
        const [yaw, pitch] = [oni.yaw[t]! * RAD, oni.pitch[t]! * RAD];
        const cos = (-Math.sin(yaw) * Math.cos(pitch) * dx - Math.sin(pitch) * dy + Math.cos(yaw) * Math.cos(pitch) * dz) / Math.max(0.1, far);
        const angle = Math.acos(Math.max(-1, Math.min(1, cos))) / RAD;
        if (angle > 60 && far > 6) continue;
        const clear = sight.clear(oni.x[t]!, from, oni.z[t]!, other.x[t]!, other.y[t]! + low, other.z[t]!) || sight.clear(oni.x[t]!, from, oni.z[t]!, other.x[t]!, other.y[t]! + low * 1.6, other.z[t]!);
        if (!clear) continue;
        const run = Math.hypot(other.x[t]! - other.x[h]!, other.z[t]! - other.z[h]!) * (TPS / STEP);
        state[k] = 1 | (angle < (far < 5 ? 35 : 20) ? 2 : 0) | (far < 16 && toward[k]! > 1.5 && run > 1.5 ? 4 : far < 7 && toward[k]! > 1.5 ? 4 : 0);
      }

      const mean = (f: (k: number) => number, a: number, b: number) => {
        let sum = 0;
        for (let k = a; k < b; k++) sum += k < n ? f(k) : 0;
        return sum / (b - a);
      };
      let seen = Number.NEGATIVE_INFINITY;
      for (let k = 1; k < n; k++) {
        if (!state[k]) continue;
        const t = k * STEP;
        // 見えていなかった人をまんなかで見て、そのまま向かっていくか、すぐそばまで来たら、見つけたとみなす
        if (state[k]! & 2 && k - seen > steps(5)) {
          const span = oni.span(t);
          const before = other.span(t - 8 * TPS);
          const chased = mean((i) => toward[i]!, k, k + steps(3)) > 2 && mean((i) => state[i]! & 1, k, k + steps(3)) > 0.35;
          const reached = Math.min(...gap.subarray(k, k + steps(4))) < 2.8;
          const touched = changes.some((c) => c.to === p && (c.by === o || c.by < 0) && c.at > t && c.at - t < 15 * TPS);
          // 鬼になったばかりのときと、さっきまで鬼だった人は除く
          if ((free || (span && t - span[0] > 3 * TPS && !before)) && (chased || reached || touched)) finds.push([t, o, p]);
        }
        // 端のほうに一瞬映っただけなら、まだ見つけていない
        if (state[k]! & 2 || (state[k - 1]! & 1 && state[k - 2]! & 1)) seen = k;
      }

      // 途切れ途切れでも、続いているあいだは 1 回の追いかけとする
      let from = -1;
      let to = -1;
      let hot = 0;
      const close = () => {
        if (from >= 0 && hot >= steps(1.6)) chases.push([from * STEP, to * STEP, o, p]);
        from = -1;
      };
      for (let k = 1; k < n; k++) {
        if (from >= 0 && k - to > steps(3)) close();
        if (!(state[k]! & 4)) continue;
        if (from < 0) [from, hot] = [k, 0];
        to = k;
        hot++;
      }
      close();
    });
  });
  // 同じ鬼が続けて何人も見つけたら、はじめの 1 人だけ
  finds.sort((a, b) => a[0] - b[0]);
  const heard = new Map<number, number>();
  const first = finds.filter(([t, o]) => {
    if (t - (heard.get(o) ?? Number.NEGATIVE_INFINITY) < 6 * TPS) return false;
    heard.set(o, t);
    return true;
  });
  // 見つけてからタッチするまでは、途中で見えなくなっても追いかけとみなす
  for (const [t, o, p] of finds) {
    const touch = changes.find((c) => c.to === p && (c.by === o || c.by < 0) && c.at > t && c.at - t < 25 * TPS);
    if (touch) chases.push([t, touch.at + TPS, o, p]);
  }
  return { finds: first, chases: chases.sort((a, b) => a[0] - b[0]) };
};

/** 角笛。録画に残っていればその時刻、無ければゲームの始まりと終わり */
const hornsOf = ({ data }: Replay): Score["horns"] => {
  const used = new Set<number>();
  const near = (at: number, kind: number, range: number) => {
    let best: number | undefined;
    let cost = range * TPS;
    (data.horns ?? []).forEach(([t, k], i) => {
      // 0 番の音は始まり、1 番の音は終わりの合図に使われていることが多い
      const c = Math.abs(t - at) + (k === kind ? 0 : 100);
      if (!used.has(i) && c < cost) [cost, best] = [c, i];
    });
    if (best === undefined) return undefined;
    used.add(best);
    return data.horns![best]![0];
  };
  const starts = data.games.map((g) => (g.start < 0 ? undefined : (near(g.start, 0, 15) ?? g.start)));
  const ends = data.games.map((g, i) => {
    // 続けて次のゲームが始まるときは、始まりの角笛だけにする
    if (data.games[i + 1]?.start === g.end) return undefined;
    return near(g.end, 1, 25) ?? (g.end < data.ticks - TPS ? g.end : undefined);
  });
  return [...starts.map((t) => [t, "start"] as const), ...ends.map((t) => [t, "end"] as const)]
    .flatMap(([t, kind]): Score["horns"] => (t === undefined ? [] : [[t, kind]]))
    .sort((a, b) => a[0] - b[0]);
};

/** 鬼のいない回 (第38回の闘技場) の試合 [始まり, 終わり]。角笛が、始まりは 0 番、終わりは 1 番の音で鳴っている */
const matchesOf = ({ data }: Replay): [number, number][] => {
  const horns = data.horns ?? [];
  const out = horns.flatMap(([t, k], i): [number, number][] => (k === 0 && horns[i + 1]?.[1] === 1 ? [[t, horns[i + 1]![0]]] : []));
  // はじめの試合は角笛が無いので、勝ちを知らせるチャットまで
  const first = data.games[0]!.start;
  const win = data.chat.find(([t, , text]) => t > first && text.includes("勝利"))?.[0];
  if (win !== undefined && win < (out[0]?.[0] ?? data.ticks)) out.unshift([first, win]);
  return out;
};

/** 角笛のあとの、曲を止めておく長さ */
const HUSH = { start: 3.5 * TPS, end: 4 * TPS };
const LAST = 60 * TPS;
/** 静かな場面の 2 曲を入れ替える間隔 */
const TURN = 110 * TPS;

export const scoreOf = (replay: Replay, hunts: { finds: Find[]; chases: Chase[] }, shots: readonly Shot[]): Score => {
  const { data } = replay;
  if (data.games.length > 0 && data.players.every((p) => p.oni.length === 0)) {
    const matches = matchesOf(replay);
    return {
      tunes: [[0, "wait"], ...matches.flatMap(([a, b], i): Score["tunes"] => [[a, ""], [a + HUSH.start, "chase"], [b, ""], [b + HUSH.end, i === matches.length - 1 ? "after" : "wait"]])],
      action: [],
      chases: [],
      finds: [],
      horns: matches.flatMap(([a, b]): Score["horns"] => [[a, "start"], [b, "end"]]),
    };
  }
  const horns = hornsOf(replay);
  const horn = (at: number, kind: "start" | "end") => horns.find(([t, k]) => k === kind && Math.abs(t - at) < 30 * TPS)?.[0];
  const tunes: Score["tunes"] = [];
  let before: number | undefined;
  if (data.games.every((g) => g.start > 0)) tunes.push([0, "wait"]);
  for (const g of data.games) {
    const start = horn(g.start, "start");
    const end = horn(g.end, "end");
    // 前のゲームのあとは、しばらくほっとしてから、次の始まりを待つ
    if (before !== undefined && g.start - before > 100 * TPS) tunes.push([before + 70 * TPS, "wait"]);
    if (start !== undefined) tunes.push([start, ""]);
    const from = start === undefined ? Math.max(0, g.start) : start + HUSH.start;
    // 終わりが録画に入っていなければ、残り 1 分の曲は流さない
    const last = end === undefined ? g.end : Math.max(from, end - LAST);
    const quiet: Score["tunes"] = [];
    for (let at = from; at < last; at += TURN) quiet.push([at, quiet.length % 2 ? "seek" : "hide"]);
    // 入れ替えたすぐあとに次の場面が来るなら、入れ替えない
    if (quiet.length > 1 && last - quiet.at(-1)![0] < 25 * TPS) quiet.pop();
    tunes.push(...quiet);
    if (end !== undefined) tunes.push([last, "last"], [end, ""], [end + HUSH.end, "after"]);
    before = end ?? g.end;
  }

  // 自動カメラが追いかけを写しているあいだ
  const shown = shots.flatMap(({ a, b, cast = [] }) =>
    hunts.chases.flatMap(([from, to, oni, other]): [number, number][] => {
      const [x, y] = [Math.max(a, from), Math.min(b, to)];
      return y > x && (cast.includes(oni) || cast.includes(other)) ? [[x, y]] : [];
    }));
  return { tunes: tunes.filter(([t]) => t < data.ticks).sort((a, b) => a[0] - b[0]), action: actionOf(shown), chases: hunts.chases, finds: hunts.finds, horns };
};
