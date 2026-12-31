// 隠れ鬼の Flashback の録画を、サイトの 3D リプレイ (/kakure-oni/<回>/replay/) のデータにする
//   node scripts/replay/convert.ts 1 2 3   (回を省くとすべて)
//   node scripts/replay/convert.ts domino-map-art-2025   (隠れ鬼ではない催し。games.ts の EVENTS)
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";
import { type Fighter, inArena, matchTeams, readMatches, uniformOf } from "./arena.ts";
import { type At, Atlas, CELL, decode, type Img, PAD, PER, type Sheet } from "./atlas.ts";
import { Blocks, type Entry, type Look, type Quad } from "./blocks.ts";
import { cameraKeys, type Lens } from "./camera-path.ts";
import { castsOf, type Climber } from "./starring.ts";
import { Reader } from "./buffer.ts";
import { type Chunk, readChunk, type Section } from "./chunks.ts";
import { type Log, plain, type Position, type Profile, readFlashback, type Recording } from "./flashback.ts";
import { EVENTS, type Film, gameInfo } from "./games.ts";
import { fireworksOf, skyOf } from "./sky.ts";
import { gearTexture } from "./gear.ts";
import { type ItemLook, Looks } from "./look.ts";
import { loadCape, loadMinecraft, loadSkin, type Minecraft, skinHash } from "./minecraft.ts";
import { motionOf, pack } from "./motion.ts";
import { accountOf, users, uuidByName } from "./names.ts";
import { checkFile, LOCAL_DIR, readList } from "../../src/lib/recordings.ts";
import { startOf } from "./when.ts";
import { FINE, type Item, type ReplayData, type ReplayPlayer, type Shot, type SpanKind } from "../../src/replay/data.ts";

const ROOT = path.join(import.meta.dirname, "../..");
const CACHE = path.join(ROOT, "node_modules/.cache/replay");
const OUT = path.join(ROOT, "public/replay");
const ARTICLES = path.join(ROOT, "src/content/articles");

/** 隠れ鬼の回か、催しの slug */
type No = number | string;
type Place = [x: number, y: number, z: number];

/** 1 人の、tick ごとの位置と向きと姿勢。f は Track の flags、ride は乗っている人の UUID とあいだに挟まっているものの数 */
interface Motion {
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  yaw: Float64Array;
  pitch: Float64Array;
  f: Uint8Array;
  ride: string[];
}

/** 録画に映っている人。local までのほかは、あとから順に決めていく */
interface Person extends Fighter {
  name: string;
  uuid: string;
  profiles: ReadonlyArray<Profile>;
  a: Motion;
  local: boolean;
  head: Log<string>;
  oni: [from: number, to: number][];
  /** 頭に鬼の印を付けたことがあるか */
  marked: boolean;
  /** 遊んでいるあいだに映っていた長さ [tick] */
  seen: number;
  /** 闘技場の試合で取った得点 */
  goals?: number;
  /** 画面の中で「鬼」の札を出す時間 */
  tags: ReadonlyArray<[from: number, to: number]>;
}

/** 作っている途中のアイテム。at と quads は、テクスチャの場所が決まってから数にする */
type ItemDraft = Omit<Item, "k"> & { k?: Item["k"]; at?: At; quads?: ReadonlyArray<Quad> };

/** 回 → 録画のファイル と 参加者 */
const sessions = new Map<No, { key: string; file: string; uuids: ReadonlySet<string> }>();
for (const file of fs.readdirSync(ARTICLES)) {
  const text = fs.readFileSync(path.join(ARTICLES, file), "utf8");
  const no = Number(text.match(/^slug: "kakure-oni\/(\d+)"/m)?.[1]);
  const zip = text.match(/r2\.dev\/((?:notion|flashback)\/[^"]+\.zip)/)?.[1];
  const id = path.basename(file, ".md");
  if (no && zip) sessions.set(no, { key: decodeURI(zip), file: path.join(LOCAL_DIR, decodeURI(zip)), uuids: new Set(users.filter((u) => u.kakureOni.includes(id)).map((u) => u.uuid)) });
}

for (const slug of Object.keys(EVENTS)) {
  const key = `flashback/${slug}.zip`;
  sessions.set(slug, { key, file: path.join(LOCAL_DIR, key), uuids: new Set() });
}
/** 表示に使う名前 */
const nameOf = (no: No) => (typeof no === "number" ? `第${no}回` : no);

const MAX_SIDE = 256;
/** 参加者のまわりに残す広さ */
const MARGIN = 28;
const TAIL = 3 * 60 * 20;

const MAP_COLORS: ReadonlyArray<number> = [
  0, 0x7fb238, 0xf7e9a3, 0xc7c7c7, 0xff0000, 0xa0a0ff, 0xa7a7a7, 0x007c00, 0xffffff, 0xa4a8b8, 0x976d4d, 0x707070, 0x4040ff, 0x8f7748, 0xfffcf5, 0xd87f33,
  0xb24cd8, 0x6699d8, 0xe5e533, 0x7fcc19, 0xf27fa5, 0x4c4c4c, 0x999999, 0x4c7f99, 0x7f3fb2, 0x334cb2, 0x664c33, 0x667f33, 0x993333, 0x191919, 0xfaee4d, 0x5cdbd5,
  0x4a80ff, 0x00d93a, 0x815631, 0x700200, 0xd1b1a1, 0x9f5224, 0x95576c, 0x706c8a, 0xba8524, 0x677535, 0xa04d4e, 0x392923, 0x876b62, 0x575c5c, 0x7a4958, 0x4c3e5c,
  0x4c3223, 0x4c522a, 0x8e3c2e, 0x251610, 0xbd3031, 0x943f61, 0x5c191d, 0x167e86, 0x3a8e8c, 0x562c3e, 0x14b485, 0x646464, 0xd8af93, 0x7fa796,
];
const MAP_SHADES: ReadonlyArray<number> = [180, 220, 255, 135];

const gz = (data: Buffer | string) => zlib.gzipSync(data, { level: 9 });
const round = (v: number, n = 100) => Math.round(v * n) / n;
const percentile = (sorted: ReadonlyArray<number>, p: number): number => sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(p * sorted.length)))]!;

/** 見えていた時間 (tick ごと) の、位置と向きと姿勢 */
function track(recording: Recording, uuids: ReadonlyArray<string>, ticks: number, dimension: string): Motion | undefined {
  const n = ticks + 1;
  const a: Motion = { x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n), yaw: new Float64Array(n), pitch: new Float64Array(n), f: new Uint8Array(n), ride: new Array<string>(n).fill("") };
  for (const uuid of uuids) {
    const p = recording.players.get(uuid)!;
    const own = recording.profiles.get(uuid)?.local === true;
    /** 見えていた間ごとの動き */
    const motions = new Array<((t: number) => Lens) | undefined>(n);
    for (const [from, to] of p.on) {
      let part: Position[] = [];
      const add = (end: number) => {
        if (part.length === 0) return;
        // 現れたときの向きは送られてこないので、次に届いた向きにする
        if (part.length > 1) {
          const [[t, x, y, z], [, , , , yaw, pitch, dimension]] = [part[0]!, part[1]!];
          part[0] = [t, x, y, z, yaw, pitch, dimension];
        }
        if (part[0]![6] === dimension) motions.fill(motionOf(part, end, own), Math.min(n, part[0]![0]), Math.min(n, end));
      };
      for (const e of p.pos) {
        if (e[0] < from || e[0] >= to) continue;
        if (part.length && e[6] !== part[0]![6]) {
          add(e[0]);
          part = [];
        }
        // 同じ tick に何度も届いたら、最後のもの
        if (part.at(-1)?.[0] === e[0]) part.pop();
        part.push(e);
      }
      add(to);
    }
    let pose = 0;
    let sit = 0;
    let ride = 0;
    let use = 0;
    for (let t = 0; t < n; t++) {
      while (pose + 1 < p.pose.length && p.pose[pose + 1]![0] <= t) pose++;
      while (sit + 1 < p.sit.length && p.sit[sit + 1]![0] <= t) sit++;
      while (ride + 1 < p.ride.length && p.ride[ride + 1]![0] <= t) ride++;
      while (use + 1 < p.use.length && p.use[use + 1]![0] <= t) use++;
      if (!motions[t]) continue;
      [a.x[t], a.y[t], a.z[t], a.yaw[t], a.pitch[t]] = motions[t]!(t);
      const k = p.pose[pose]?.[1] ?? 0;
      a.ride[t] = p.ride[ride]?.[0]! <= t ? p.ride[ride]![1] : "";
      a.f[t] = 1 | (k === 5 ? 2 : 0) | (k === 1 || k === 2 || k === 3 || k === 4 ? 4 : 0) | (p.sit[sit]?.[1] || k === 10 ? 8 : 0) | (k === 1 ? 16 : 0);
      // 手のものを使っている (弓を引く・望遠鏡をのぞく・食べるなど)
      if (p.use[use]?.[0]! <= t && p.use[use]![1] & 1) a.f[t]! |= p.use[use]![1] & 2 ? 96 : 32;
    }
  }
  // 見えていない間は、直前の位置のままにする (続けて同じ値のほうが小さくなる)
  let first = a.f.findIndex((f) => f !== 0);
  for (let t = 0, from = Math.max(0, first); t < n; t++) {
    if (a.f[t]) from = t;
    else for (const k of ["x", "y", "z", "yaw", "pitch"] as const) a[k][t] = a[k][from]!;
  }
  return first < 0 ? undefined : a;
}

/**
 * 人に乗っている人の位置を、乗られている人の位置から決める。
 * サーバーは乗っている人の位置を細かくは送ってこないので、録画の位置のままでは 0.1 秒ほど遅れて付いてくる。
 * ゲームの画面では、いつも乗っているものにぴったり付いている
 */
function seat(people: ReadonlyArray<Person>) {
  const owner: ReadonlyMap<string, Person> = new Map(people.flatMap((p) => p.profiles.map((e): [string, Person] => [e.uuid, p])));
  const n = Math.max(0, ...people.map((p) => p.a.f.length));
  for (let t = 0; t < n; t++) {
    const done = new Set<Person>();
    const place = (p: Person) => {
      if (done.has(p)) return;
      done.add(p);
      if (!(p.a.f[t]! & 1) || !p.a.ride[t]) return;
      const [uuid, between] = p.a.ride[t]!.split(" ");
      const under = owner.get(uuid);
      if (!under || under === p || !(under.a.f[t]! & 1)) return;
      // 人の上に人が乗り、その上にまた人が乗ることもある
      place(under);
      // 背の高さ (立つ・しゃがむ・はう) の上に、挟まっているものの高さ 0.5 を足し、座る深さ 0.6 を引く
      const height = (under.a.f[t]! & 4 ? 0.6 : under.a.f[t]! & 2 ? 1.5 : 1.8) + 0.5 * Number(between) - 0.6;
      [p.a.x[t], p.a.z[t]] = [under.a.x[t]!, under.a.z[t]!];
      // 位置は細かさを決めて書き出すので、端数で上下に震えないようにそろえる
      p.a.y[t] = under.a.y[t]! + Math.round(height * FINE.place) / FINE.place;
    };
    for (const p of people) place(p);
  }
}

/** 落ちるブロックの高さ [tick, y] を、まっすぐつないでも tolerance より大きくずれないところだけにする */
function thin(points: ReadonlyArray<[tick: number, y: number]>, tolerance = 0.2): ReadonlyArray<[tick: number, y: number]> {
  const keep = new Set([0, points.length - 1]);
  const split = (a: number, b: number) => {
    let [far, at] = [tolerance, -1];
    for (let i = a + 1; i < b; i++) {
      const f = (points[i]![0] - points[a]![0]) / (points[b]![0] - points[a]![0]);
      const d = Math.abs(points[a]![1] + (points[b]![1] - points[a]![1]) * f - points[i]![1]);
      if (d > far) [far, at] = [d, i];
    }
    if (at < 0) return;
    keep.add(at);
    split(a, at);
    split(at, b);
  };
  split(0, points.length - 1);
  return points.filter((_, i) => keep.has(i));
}

/** 編集した動画の、カメラと時刻。書き出した画面の縦の画角は 70 度 */
function filmOf(slug: No, { cues, cuts }: Film, [x0, y0, z0]: Place, racers: ReadonlyArray<{ i: number; a: Motion; climb: NonNullable<Climber["climb"]> }>, raceEnd: number): NonNullable<ReplayData["video"]> {
  const scenes: Record<string, ReadonlyArray<ReadonlyArray<number>>> = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, `video-${slug}.json`), "utf8"));
  const shots = cuts.map(([a, b, scene]): Shot => ({
    a,
    b,
    // 競争のあいだは、写っている人の時間を右下に出す
    ...(a < raceEnd ? { casts: castsOf(scenes[scene]!, racers.map((r) => ({ ...r.a, climb: r.climb })), a, b).map(([t, cast]) => [t, cast.map((i) => racers[i]!.i)]) } : {}),
    panes: [{ lens: [70, 0, 0], keys: cameraKeys(scenes[scene]!, a, b).map(([t, x, y, z, yaw, pitch]) => [t, round(x - x0), round(y - y0), round(z - z0), round(yaw), round(pitch)]) }],
  }));
  return { off: cues[0]!.a, len: cuts.at(-1)![1] - cues[0]!.a, shots, cues };
}

/** 角度を、360 度をまたいでも続くようにする */
const turn = (values: Float64Array): Float64Array => {
  const out = new Float64Array(values.length);
  let add = 0;
  for (let i = 0; i < values.length; i++) {
    if (i) {
      const d = values[i]! - values[i - 1]!;
      if (d > 180) add -= 360 * Math.round(d / 360);
      else if (d < -180) add += 360 * Math.round(-d / 360);
    }
    out[i] = values[i]! + add;
  }
  return out;
};

/** チャットの行から、参加者たちの発言だけを取り出す (個人宛てのメッセージや、サーバーのお知らせは除く) */
function chatLine([tick, body, sender]: Recording["chat"][number]): ReplayData["chat"][number] | undefined {
  const text = plain(body).trim();
  if (sender) return /^[A-Za-z0-9_]{2,16}$/.test(sender) ? [tick, sender, text] : undefined;
  const m = text.match(/^[MNR]\s+[^A-Za-z0-9_\s:]?\s*([A-Za-z0-9_]{2,16})[^A-Za-z0-9_\s:]?\s*: ([\s\S]+)$/u);
  return m ? [tick, m[1]!, m[2]!.trim()] : undefined;
}

async function convert(no: No) {
  const session = sessions.get(no);
  if (!session) throw new Error(`${nameOf(no)}の録画がありません`);
  // R2 に上げたものと違う録画から作らないように、ハッシュ値の一覧と比べる。新しい回は、まだ一覧に無いことがある
  const same = await checkFile(session.file, readList()?.[session.key]);
  if (same.status === "unlisted") {
    console.log(`${nameOf(no)} 注意: 録画がハッシュ値の一覧にありません。npm run recordings update ${no} で足してください`);
  }
  else if (same.status !== "ok") throw new Error(`${nameOf(no)}の録画 (${path.relative(ROOT, session.file)}) を使えません: ${same.detail}`);
  const info = gameInfo(no);
  let mc!: Minecraft;
  const rec = readFlashback(session.file, (version) => (mc = loadMinecraft(version, CACHE)).ids);
  const { states, lang, asset } = mc;
  const matches = info.arena ? readMatches(rec, states) : [];
  const games = [...info.games, ...matches.map(({ start, end }, i) => ({ start, end, label: `${i + 1} 試合目` }))].map((g) => ({ ...g, end: Math.min(g.end ?? rec.ticks, rec.ticks) }));
  const last = games.at(-1)?.end ?? rec.ticks;
  const ticks = Math.min(rec.ticks, last + (info.tail ?? TAIL));
  const playing = (t: number) => games.length === 0 || games.some((g) => t >= g.start && t <= g.end);

  // ---- どこで遊んでいたか
  const local = [...rec.profiles.values()].find((p) => p.local);
  let entry = 0;
  const mainTicks = new Map<string, number>();
  for (let t = 0; t <= ticks; t++) {
    while (entry + 1 < rec.dimensions.length && rec.dimensions[entry + 1]![0] <= t) entry++;
    if (playing(t)) mainTicks.set(rec.dimensions[entry]![1], (mainTicks.get(rec.dimensions[entry]![1]) ?? 0) + 1);
  }
  const dimension = [...mainTicks].sort((a, b) => b[1] - a[1])[0]![0];

  // 同じ名前のものは 1 人にまとめる (寝たり回ったりしている間は、別の UUID の分身が現れる)
  const byName = new Map<string, Profile[]>();
  for (const uuid of rec.players.keys()) {
    const profile = rec.profiles.get(uuid);
    if (!profile?.name || !/^[A-Za-z0-9_]{2,16}$/.test(profile.name)) continue;
    if (!byName.has(profile.name)) byName.set(profile.name, []);
    byName.get(profile.name)!.push(profile);
  }
  const people: Person[] = [];
  for (const [name, profiles] of byName) {
    // 本人 (サイトのユーザーの UUID か、スキンの付いた UUID v4) を先に、分身をあとに重ねる
    profiles.sort((a, b) => Number(b.local) - Number(a.local) || Number(accountOf.has(b.uuid)) - Number(accountOf.has(a.uuid)) || Number(b.uuid[14] === "4") - Number(a.uuid[14] === "4"));
    const a = track(rec, profiles.map((p) => p.uuid), ticks, dimension);
    if (a) people.push({ name, uuid: profiles[0]!.uuid, profiles, a, local: profiles.some((p) => p.local), head: [], oni: [], marked: false, seen: 0, tags: [] });
  }
  seat(people);
  const tableNames = info.table?.rows.map((r) => r.name) ?? [];
  const known = new Set([...tableNames, ...people.filter((p) => session.uuids.has(accountOf.get(p.uuid)!)).map((p) => p.name), local?.name]);

  // ---- 頭の印から分かる、鬼だった時間
  const isMark = (v: string) => v !== "" && (/"id":"redstone_block"/.test(v) || /"label":"パトランプ/.test(v));
  for (const p of people) {
    const head = rec.players.get(p.profiles[0]!.uuid)!.head.filter(([t]) => t <= ticks);
    p.head = head;
    p.oni = [];
    head.forEach(([t, v], i) => {
      if (!isMark(v)) return;
      const to = Math.min(ticks, head[i + 1]?.[0] ?? ticks);
      // 付け直しの短い切れ目はつなげる
      if (p.oni.length && t - p.oni.at(-1)![1] <= 20) p.oni.at(-1)![1] = to;
      else p.oni.push([t, to]);
    });
    p.marked = p.oni.length > 0;
    p.oni = info.marks ? p.oni.filter(([a, b]) => b > a) : [];
    p.seen = 0;
    for (let t = 0; t <= ticks; t++) if (p.a.f[t] && playing(t)) p.seen++;
    if (EVENTS[no] && p.a.f.some((f) => f)) known.add(p.name);
    if (!info.arena) continue;
    // 闘技場の回は参加者の記録が無いので、試合に出た人と、サイトのユーザーのうち会場で見ていた人にする
    p.team = uniformOf(rec.players.get(p.profiles[0]!.uuid)!.chest, ticks);
    const watched = accountOf.has(p.uuid) && p.a.f.some((f, t) => f & 1 && playing(t) && inArena(p.a.x[t]!, p.a.z[t]!));
    if (p.team.length || watched) known.add(p.name);
  }

  // ---- 残す範囲
  const players = people.filter((p) => known.has(p.name) || p.marked);
  const cloud: Record<"x" | "y" | "z", number[]> = { x: [], y: [], z: [] };
  for (const p of players) for (let t = 0; t <= ticks; t += 5) if (p.a.f[t] && playing(t)) for (const k of ["x", "y", "z"] as const) cloud[k].push(p.a[k][t]!);
  for (const k of ["x", "y", "z"] as const) cloud[k].sort((a, b) => a - b);
  const video: { origin: Place; off: number; len: number; shots: ReadonlyArray<Pick<Shot, "a" | "b" | "panes"> & { player: string; with?: ReadonlyArray<string> }> } | undefined = no === 1 ? JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "video-1.json"), "utf8")) : undefined;

  const cached = new Map<number, Buffer>();
  if (rec.zip.has("level_chunk_caches/0")) {
    for (let f = 0; rec.zip.has(`level_chunk_caches/${f}`); f++) {
      const r = new Reader(rec.zip.read(`level_chunk_caches/${f}`));
      for (let i = f * 10000; r.left > 0; i++) cached.set(i, r.bytes(r.i32()));
    }
  }
  const body = (c: number | Buffer): Buffer => {
    if (typeof c !== "number") return c;
    const r = new Reader(cached.get(c)!);
    r.varint();
    return r.b.subarray(r.o);
  };
  const chunks = rec.chunks.filter(([t, , d]) => t <= ticks && d === dimension);
  const position = (c: number | Buffer): [x: number, z: number] => {
    const b = body(c);
    return [b.readInt32BE(0), b.readInt32BE(4)];
  };
  const have: Record<"x" | "z", [from: number, to: number]> = { x: [Infinity, -Infinity], z: [Infinity, -Infinity] };
  for (const [, c] of chunks) {
    const [x, z] = position(c);
    have.x = [Math.min(have.x[0], x * 16), Math.max(have.x[1], x * 16 + 16)];
    have.z = [Math.min(have.z[0], z * 16), Math.max(have.z[1], z * 16 + 16)];
  }
  const span = (k: "x" | "z"): [from: number, to: number] => {
    let a = Math.floor(percentile(cloud[k], 0.002)) - MARGIN;
    let b = Math.ceil(percentile(cloud[k], 0.998)) + MARGIN;
    if (b - a > MAX_SIDE) {
      // 広すぎるときは、いちばん長くいたところを残す
      const list = cloud[k];
      let best: [count: number, from: number] = [0, a];
      for (let i = 0, j = 0; i < list.length; i++) {
        while (j < list.length && list[j]! <= list[i]! + MAX_SIDE - 2 * MARGIN) j++;
        if (j - i > best[0]) best = [j - i, (list[i]! + list[j - 1]!) / 2 - MAX_SIDE / 2];
      }
      a = Math.round(best[1]);
      b = a + MAX_SIDE;
    }
    return [Math.max(a, have[k][0]), Math.min(b, have[k][1])];
  };
  let [x0, x1] = span("x");
  let [z0, z1] = span("z");
  let y0 = Math.floor(percentile(cloud.y, 0.002)) - 14;
  let y1 = Math.ceil(percentile(cloud.y, 0.998)) + 72;
  if (info.area) [x0, y0, z0, x1, y1, z1] = info.area;
  if (video) {
    [x0, y0, z0] = video.origin;
    [x1, y1, z1] = [x0 + 192, y0 + 186, z0 + 183];
  }

  // ---- 世界
  const atlas = new Atlas();
  const white = atlas.tile(Buffer.alloc(1024, 255));
  const blocks = new Blocks(mc, atlas);
  /** 残す範囲に掛かるチャンク。first は、その場所で最初に届いたもの */
  const near: { t: number; c: number | Buffer; x: number; z: number; first?: boolean }[] = [];
  for (const [t, c] of chunks) {
    const [x, z] = position(c);
    if (x * 16 + 16 > x0 && x * 16 < x1 && z * 16 + 16 > z0 && z * 16 < z1) near.push({ t, c, x, z });
  }
  if (near.length === 0) throw new Error("地形がありません");
  const height = readChunk(body(near[0]!.c), rec.pv).sections.length * 16;
  const minY = height === 256 ? 0 : -64;
  y0 = Math.max(minY, y0);
  y1 = Math.min(minY + height, y1);
  let NY = y1 - y0;
  const NX = x1 - x0;
  const NZ = z1 - z0;
  const layer = NX * NZ;
  let world = new Uint16Array(layer * NY);
  const [bx, bz] = [Math.ceil(NX / 4), Math.ceil(NZ / 4)];
  const biomeGrid = new Uint8Array(bx * bz * Math.ceil(NY / 4));
  const skulls = new Map<number, string>();
  const skullType = mc.ids.blockEntities.indexOf("skull");
  /** チャンクの中の、残す範囲のブロックごとに呼ぶ */
  const each = (chunk: Chunk, f: (i: number, v: number, x: number, y: number, z: number, section: Section) => void) => {
    for (let y = y0; y < y1; y++) {
      const section = chunk.sections[(y - minY) >> 4]!;
      const ly = (y - minY) & 15;
      const single = typeof section.blocks === "number";
            for (let z = Math.max(z0, chunk.z * 16); z < Math.min(z1, chunk.z * 16 + 16); z++) {
        for (let x = Math.max(x0, chunk.x * 16); x < Math.min(x1, chunk.x * 16 + 16); x++) {
          const v = single ? section.blocks : section.blocks[(ly << 8) | ((z & 15) << 4) | (x & 15)]!;
          f(((y - y0) * NZ + (z - z0)) * NX + (x - x0), v, x, y, z, section);
        }
      }
    }
  };
  // まず、それぞれのチャンクの最初の様子を並べる
  const loadedAt = new Map<string, number>();
  for (const e of near) {
    const key = `${e.x},${e.z}`;
    if (loadedAt.has(key)) continue;
    loadedAt.set(key, e.t);
    e.first = true;
    const chunk = readChunk(body(e.c), rec.pv);
    each(chunk, (i, v, x, y, z, section) => {
      world[i] = v;
      if ((y - y0) & 3 || (z - z0) & 3 || (x - x0) & 3) return;
      biomeGrid[(((y - y0) >> 2) * bz + ((z - z0) >> 2)) * bx + ((x - x0) >> 2)] =
        typeof section.biomes === "number" ? section.biomes : section.biomes[((((y - minY) & 15) >> 2) << 4) | (((z & 15) >> 2) << 2) | ((x & 15) >> 2)]!;
    });
    for (const b of chunk.entities) {
      if (b.type !== skullType || b.x < x0 || b.x >= x1 || b.z < z0 || b.z >= z1 || b.y < y0 || b.y >= y1) continue;
      const textures = b.data?.profile?.properties?.find((p: { name: string }) => p.name === "textures")?.value;
      if (textures) skulls.set(((b.y - y0) * NZ + (b.z - z0)) * NX + (b.x - x0), textures);
    }
  }

  // 空か参加者のいたところから、透けるブロックだけを通ってたどり着けるところが、見えるところ。
  // サーバーは透視対策で、見えないところに偽の鉱石や偽の空洞を入れて送ってくる。読み直すたびに変わるので、見えないところの変化は取り込まない
  const solidState = new Uint8Array(states.length);
  const checked = new Uint8Array(states.length);
  const check = async (list: Iterable<number>) => {
    for (const v of new Set(list)) {
      if (checked[v]) continue;
      checked[v] = 1;
      solidState[v] = (await blocks.entry(states[v]!))?.k === "f" ? 1 : 0;
    }
  };
  const updates = rec.blocks.filter(([t, x, y, z, , d]) => t <= ticks && d === dimension && x >= x0 && x < x1 && y >= y0 && y < y1 && z >= z0 && z < z1);
  await check(world);
  await check(updates.map((e) => e[4]));
  const now = world.slice();
  const seeds: number[] = [];
  for (const p of people) {
    for (let t = 0; t <= ticks; t += 2) {
      const [x, y, z] = [Math.floor(p.a.x[t]!) - x0, Math.floor(p.a.y[t]! + 1) - y0, Math.floor(p.a.z[t]!) - z0];
      if (p.a.f[t] && x >= 0 && x < NX && y >= 0 && y < NY && z >= 0 && z < NZ) seeds.push((y * NZ + z) * NX + x);
    }
  }
  const around = (i: number, f: (i: number) => void) => {
    const x = i % NX;
    const z = Math.floor(i / NX) % NZ;
    if (x > 0) f(i - 1);
    if (x < NX - 1) f(i + 1);
    if (z > 0) f(i - NX);
    if (z < NZ - 1) f(i + NX);
    if (i >= layer) f(i - layer);
    if (i + layer < world.length) f(i + layer);
  };
  /** 1: たどり着ける透けるところ */
  const air = new Uint8Array(world.length);
  const flood = (from: Iterable<number>) => {
    const stack: number[] = [];
    const visit = (i: number) => {
      if (air[i] || solidState[now[i]!]) return;
      air[i] = 1;
      stack.push(i);
    };
    for (const i of from) visit(i);
    while (stack.length) around(stack.pop()!, visit);
  };
  for (let i = world.length - layer; i < world.length; i++) seeds.push(i);
  flood(seeds);
  const touches = (i: number) => {
    let r = air[i] === 1;
    around(i, (j) => (r ||= air[j] === 1));
    return r;
  };

  // 続きは時間の順に、ブロックの変化と、読み直されたチャンクとの違いを取り込む
  const events: [tick: number, at: number, state: number][] = [];
  let u = 0;
  const applyUpdates = (until: number) => {
    for (; u < updates.length && updates[u]![0] < until; u++) {
      const [t, x, y, z, v] = updates[u]!;
      const i = ((y - y0) * NZ + (z - z0)) * NX + (x - x0);
      if (now[i] === v || !(loadedAt.get(`${x >> 4},${z >> 4}`)! <= t)) continue;
      now[i] = v;
      events.push([t, i, v]);
      if (!solidState[v] && touches(i)) flood([i]);
    }
  };
  for (const e of near) {
    if (e.first) continue;
    applyUpdates(e.t);
    const fresh = new Map<number, number>();
    each(readChunk(body(e.c), rec.pv), (i, v) => {
      if (now[i] !== v) fresh.set(i, v);
    });
    await check(fresh.values());
    // 見えるところに触れている違いだけを取り込む。それで開いたところの先も見る
    const queue = [...fresh.keys()].filter(touches);
    while (queue.length) {
      const i = queue.pop()!;
      const v = fresh.get(i);
      if (v === undefined) continue;
      fresh.delete(i);
      now[i] = v;
      events.push([e.t, i, v]);
      if (solidState[v]) continue;
      air[i] = 1;
      around(i, (j) => fresh.has(j) && queue.push(j));
    }
  }
  applyUpdates(Infinity);

  // 上の空いているところは切る
  let top = 0;
  for (let i = world.length - 1; i >= 0 && !top; i--) if (states[world[i]!]!.name !== "air") top = Math.floor(i / layer);
  for (const [, i, s] of events) if (states[s]!.name !== "air") top = Math.max(top, Math.floor(i / (NX * NZ)));
  if (!video) NY = Math.min(NY, top + 2);
  const size = NX * NY * NZ;
  world = world.subarray(0, size);

  // ---- 見た目の種類 (パレット)
  /** 見えない (air) は 0 */
  const palette: (Entry | null)[] = [null];
  const looks = new Map([["null", 0]]);
  /** 状態の番号 (頭のスキンが付くものは、番号とスキン) → パレットの番号 */
  const lookOf = new Map<number | string, number>();
  const add = async (key: number | string, state: Look) => {
    if (lookOf.has(key)) return;
    const e = await blocks.entry(state);
    const text = e === null ? "null" : JSON.stringify(e, (k, v) => (k === "img" || k === "data" ? undefined : k === "sheet" ? v.key : v));
    let i = looks.get(text);
    if (i === undefined) {
      i = palette.length;
      palette.push(e);
      looks.set(text, i);
    }
    lookOf.set(key, i);
  };
  const used = new Set(world);
  for (const [, i, s] of events) if (i < size) used.add(s);
  const falls = info.area ? rec.falls.filter((f) => f.dimension === dimension && f.t0 <= ticks) : [];
  for (const f of falls) used.add(f.state);
  for (const s of used) await add(s, states[s]!);
  const headUsers = new Map<string, Look["skin"]>();
  for (const [i, textures] of skulls) {
    if (i >= size || !/^player_(wall_)?head$/.test(states[world[i]!]!.name)) continue;
    const skin = await loadSkin(textures, CACHE);
    if (!skin) continue;
    const key = `${world[i]}:${skin.hash}`;
    if (!headUsers.has(skin.hash)) {
      const img = await decode(skin.png);
      // 頭のところ (上の 64x16) だけ使う
      headUsers.set(skin.hash, img.w === 64 ? { key: `skin:${skin.hash}`, img: { data: img.data.subarray(0, 64 * 16 * 4), w: 64, h: 16 } } : undefined);
    }
    if (headUsers.get(skin.hash)) await add(key, { ...states[world[i]!]!, skin: headUsers.get(skin.hash) });
  }

  const look = new Uint16Array(size);
  const single = new Map<number, number>(); // 状態 → 見た目 (速くするため)
  for (const s of used) single.set(s, lookOf.get(s)!);
  for (let i = 0; i < size; i++) look[i] = single.get(world[i]!)!;
  for (const [i, textures] of skulls) {
    if (i >= size) continue;
    const hash = skinHash(textures);
    const v = lookOf.get(`${world[i]}:${hash}`);
    if (v !== undefined) look[i] = v;
  }

  // 見た目の変わらない変化と、点滅し続けるブロックを除く
  const current = new Map<number, number>();
  const counts = new Map<number, number>();
  let changes: [tick: number, at: number, look: number][] = [];
  for (const [t, i, s] of events) {
    if (i >= size) continue;
    const v = single.get(s)!;
    if ((current.get(i) ?? look[i]) === v) continue;
    current.set(i, v);
    counts.set(i, (counts.get(i) ?? 0) + 1);
    changes.push([t, i, v]);
  }
  changes = changes.filter(([, i]) => counts.get(i)! <= 100);
  // 同じ tick の間に何度も変わったら、最後だけにする
  const lastAt = new Map<string, number>();
  changes.forEach(([t, i], k) => lastAt.set(`${t},${i}`, k));
  changes = changes.filter(([t, i], k) => lastAt.get(`${t},${i}`) === k);

  // 見えないところは 1 種類のブロックで埋め、変化も除く
  const seen = new Uint8Array(size);
  for (let i = 0; i < size; i++) if (air[i]) {
    seen[i] = 1;
    around(i, (j) => (seen[j] = 1));
  }
  changes = changes.filter(([, i]) => seen[i]);
  let common = palette.findIndex((p) => p?.n === "stone");
  if (common < 0) {
    common = palette.length;
    palette.push(await blocks.entry(states.find((b) => b?.name === "stone")!));
  }
  for (let i = 0; i < size; i++) if (!seen[i]) look[i] = common;

  // 使っていないものを詰める
  const alive = new Set([0, ...look]);
  for (const [, , v] of changes) alive.add(v);
  for (const f of falls) alive.add(single.get(f.state)!);
  const index: ReadonlyMap<number, number> = new Map([...alive].sort((a, b) => a - b).map((v, i) => [v, i]));
  for (let i = 0; i < size; i++) look[i] = index.get(look[i]!)!;

  // ---- 草の側面。バイオームの色を重ねた絵を、色ごとに作る
  const tints: number[][][] = [];
  const names: string[] = [];
  const biomeIndex = new Map<number, number>();
  const grassMap = await decode(asset.read("textures/colormap/grass.png"));
  const foliageMap = await decode(asset.read("textures/colormap/foliage.png"));
  const hex = (n: number | string) => (typeof n === "string" ? Number.parseInt(n.replace("#", ""), 16) : Number(n));
  const rgb = (n: number | string) => [(hex(n) >> 16) & 255, (hex(n) >> 8) & 255, hex(n) & 255];
  const pick = (map: Img, t: number, h: number) => {
    const T = Math.max(0, Math.min(1, t));
    const H = Math.max(0, Math.min(1, h)) * T;
    const o = (Math.floor((1 - H) * 255) * 256 + Math.floor((1 - T) * 255)) * 4;
    return [...map.data.subarray(o, o + 3)];
  };
  const by = Math.ceil(NY / 4);
  const grid = new Uint8Array(bx * bz * by);
  for (let i = 0; i < grid.length; i++) {
    const id = biomeGrid[i]!;
    if (!biomeIndex.has(id)) {
      const b: { name: string; data?: any } = rec.biomes[id] ?? { name: "plains" };
      const data = b.data ?? { temperature: 0.8, downfall: 0.4, effects: { water_color: 0x3f76e4 } };
      const fx = data.effects ?? {};
      let grass = fx.grass_color !== undefined ? rgb(fx.grass_color) : pick(grassMap, data.temperature, data.downfall);
      if (fx.grass_color_modifier === "swamp") grass = rgb(0x6a7039);
      if (fx.grass_color_modifier === "dark_forest") grass = grass.map((v, k) => ((v & 0xfe) + rgb(0x28340a)[k]!) >> 1);
      const leaf = fx.foliage_color !== undefined ? rgb(fx.foliage_color) : pick(foliageMap, data.temperature, data.downfall);
      const tint = [grass, leaf, rgb(fx.water_color ?? 0x3f76e4)];
      const same = tints.findIndex((v) => JSON.stringify(v) === JSON.stringify(tint));
      if (same >= 0) biomeIndex.set(id, same);
      else {
        biomeIndex.set(id, tints.length);
        tints.push(tint);
        names.push(b.name);
      }
    }
    grid[i] = biomeIndex.get(id)!;
  }
  const side = await decode(asset.read("textures/block/grass_block_side.png"));
  const over = await decode(asset.read("textures/block/grass_block_side_overlay.png"));
  const gside = tints.map(([grass]) => {
    const t = Buffer.from(side.data);
    for (let i = 0; i < 1024; i += 4) if (over.data[i + 3]! > 127) for (let k = 0; k < 3; k++) t[i + k] = (over.data[i + k]! * grass![k]!) / 255;
    return atlas.tile(t);
  });

  // ---- アイテム (頭にかぶったもの・落ちているもの・額縁の中)
  const items: ItemDraft[] = [];
  const itemIndex = new Map<string, number>();
  const skinFiles = new Map<string, string>();
  const saveSkin = async (textures: string | undefined) => {
    const skin = textures && (await loadSkin(textures, CACHE));
    if (!skin) return undefined;
    if (!skinFiles.has(skin.hash)) {
      const file = path.join(OUT, "skins", `${skin.hash.slice(0, 20)}.png`);
      if (!fs.existsSync(file)) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const tmp = `${file}.${process.pid}`;
        fs.writeFileSync(tmp, await sharp(skin.png).png({ compressionLevel: 9 }).toBuffer());
        fs.renameSync(tmp, file);
      }
      skinFiles.set(skin.hash, path.basename(file));
    }
    return { file: skinFiles.get(skin.hash)!, slim: skin.slim };
  };
  /** 防具・エリトラ・マントの絵。どの回でも同じものは 1 つにする */
  const saveGear = async (img: Img) => {
    const png = await sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
    const name = `${crypto.createHash("sha256").update(img.data).digest("hex").slice(0, 20)}.png`;
    const file = path.join(OUT, "gear", name);
    if (!fs.existsSync(file)) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}`;
      fs.writeFileSync(tmp, png);
      fs.renameSync(tmp, file);
    }
    return name;
  };
  const itemLooks = new Looks(mc, atlas, blocks, (n) => tints[0]![n - 1]!);
  /** using: 使っているあいだの見た目 */
  const item = async (text: string, using = false): Promise<number> => {
    const key = using ? `使用 ${text}` : text;
    if (itemIndex.has(key)) return itemIndex.get(key)!;
    const { id, label, profile, trim, dye, potion } = JSON.parse(text);
    const name = lang[`item.minecraft.${id}`] ?? lang[`block.minecraft.${id}`] ?? id;
    const e: ItemDraft = { id, n: name };
    if (label && label !== name) e.l = label;
    if (id === "player_head") {
      const skin = await saveSkin(profile);
      e.k = "head";
      if (skin) e.skin = skin.file;
    } else if (/"label":"パトランプ/.test(text)) e.k = "lamp";
    else if (/眼鏡|メガネ|めがね|サングラス/.test(label ?? "")) e.k = "glasses";
    else {
      const gear = await gearTexture(asset, { id, trim, dye });
      e.k = !gear ? "block" : id === "elytra" ? "elytra" : /_helmet$/.test(id) ? "helmet" : "armor";
      if (gear) e.gear = await saveGear(gear);
    }
    // 立方体のブロックは立方体、ほかは絵 1 枚で描く
    const s = states.findIndex((b) => b.name === id);
    if (s >= 0) {
      const b = await blocks.entry(states[s]!);
      if (b?.tx) {
        e.tb = b.tx.map((t) => (t === -1 ? gside[0]! : t));
        if (typeof b.tm === "object") e.tm = b.tm.map((m) => (m === 4 ? b.tf! : m ? tints[0]![m - 1]! : 0));
      }
    }
    const { hold, at, m, quads } = await itemLooks.look({ id, dye, potion }, using);
    if (hold) e.hold = hold;
    if (!e.tb && quads) e.quads = quads;
    else if (!e.tb && at) Object.assign(e, { at, m });
    itemIndex.set(key, items.length);
    items.push(e);
    return items.length - 1;
  };
  /** 手に持っているもの。使っているあいだの見た目が違うものは、その番号も付ける */
  const heldItem = async (text: string) => {
    const i = await item(text);
    if (items[i]!.use === undefined) {
      const using = await itemLooks.look(JSON.parse(text), true);
      const look = ({ hold, at, m }: ItemLook) => JSON.stringify([hold, at?.tile, m]);
      items[i]!.use = look(using) === look(await itemLooks.look(JSON.parse(text))) ? -1 : await item(text, true);
    }
    return i;
  };

  /** 残す範囲の中にあって、石で埋めていないところか */
  const shows = (x: number, y: number, z: number) => x >= x0 && x < x1 && z >= z0 && z < z1 && y >= y0 && y < y0 + NY && seen[((y - y0) * NZ + (z - z0)) * NX + (x - x0)];

  // ---- 額縁
  /** 面 1 つ。[明るさ, 地図かタイルの番号, [x, y, z, テクスチャの中の位置 s, t] x 4, テクスチャの使う範囲] */
  type Flat = [shade: number, tile: number, pts: ReadonlyArray<ReadonlyArray<number>>, range?: [from: number, to: number]];
  const mapIds: number[] = [];
  const mapQuads: Flat[] = [];
  const frameQuads: Flat[] = [];
  const facing: ReadonlyArray<Place> = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];
  const frameBack: Record<string, { tile: number }> = {};
  for (const f of rec.frames.values()) {
    if (f.dimension !== dimension || !facing[f.facing]) continue;
    const [px, py, pz] = [Math.floor(f.x), Math.floor(f.y), Math.floor(f.z)];
    if (!shows(px, py, pz)) continue;
    const n = facing[f.facing]!;
    // 額縁の面の、右と上
    const right = n[1] ? [1, 0, 0] : [n[2], 0, -n[0]];
    const up = n[1] ? [0, 0, -n[1]] : [0, 1, 0];
    const center = (depth: number) => [px - x0 + 0.5, py - y0 + 0.5, pz - z0 + 0.5].map((v, i) => v - n[i]! * (0.5 - depth));
    const shade = n[1] > 0 ? 1 : n[1] < 0 ? 0.5 : n[2] ? 0.8 : 0.6;
    const quad = (half: number, depth: number, turns: number) => {
      const c = center(depth);
      const a = (-turns * Math.PI) / 4;
      return ([[-1, 1, 0, 0], [-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0]] as const).map(([r, w, s, t]) => {
        const [R, W] = [r * Math.cos(a) - w * Math.sin(a), r * Math.sin(a) + w * Math.cos(a)];
        return [...c.map((v, i) => round(v + (right[i]! * R + up[i]! * W) * half, 1000)), s, t];
      });
    };
    const component = f.item?.components?.map_id;
    const mapId = typeof component === "object" ? component?.id : component;
    if (mapId !== undefined && rec.maps.has(mapId)) {
      if (!mapIds.includes(mapId)) mapIds.push(mapId);
      mapQuads.push([shade, mapIds.indexOf(mapId), quad(0.5, 0.01, (f.rotation % 4) * 2)]);
      continue;
    }
    const back = f.glow ? "block/glow_item_frame" : "block/item_frame";
    if (!frameBack[back]) frameBack[back] = { tile: atlas.tile(blocks.square((await blocks.image(back))!)) };
    frameQuads.push([shade, frameBack[back]!.tile, quad(0.375, 0.04, 0), [3 / 16 - 1 / 16, 13 / 16 + 1 / 16]]);
    if (f.item) {
      const it = items[await item(rec.describe(f.item))]!;
      const tile = it.tb ? it.tb[4]! : (it.at?.tile ?? it.quads?.find((q) => q.at.tile !== undefined)?.at.tile);
      if (tile !== undefined) frameQuads.push([f.glow ? 1 : shade, tile, quad(0.25, 0.06, f.rotation), [0, 1]]);
    }
  }

  // ---- 絵画。場所は、絵の中心があるブロック
  const paintings: { at: ReadonlyArray<number>; sheet: Sheet }[] = [];
  for (const { x, y, z, facing: side, variant, dimension: d } of rec.paintings.values()) {
    if (d !== dimension || side < 2 || !facing[side] || !shows(x, y, z)) continue;
    // 種類が送られてこないのは、最初の種類のとき
    const { width, height, asset_id } = typeof variant === "object" ? variant : rec.variants[variant ?? 0]!.data;
    const name = `painting/${asset_id.replace("minecraft:", "")}`;
    const img = await blocks.image(name);
    if (img) paintings.push({ at: [x - x0, y - y0, z - z0, side, width, height], sheet: atlas.sheet(name, img) });
  }
  const paintingBack = paintings.length ? atlas.tile(blocks.square((await blocks.image("painting/back"))!)) : undefined;

  // ---- 参加者と鬼の表
  const visible = players.filter((p) => p.a.f.some((f) => f & 1));
  /** 終わりを過ぎた帯は切る */
  const rows: ReplayData["rows"] = [];
  if (info.table) {
    const { start, end, slot } = info.table;
    const e = end ?? games[0]?.end ?? ticks;
    const merge = (slots: ReadonlyArray<number> | undefined, kind: SpanKind) => {
      const out: [number, number, SpanKind][] = [];
      for (const k of slots ?? []) {
        if (out.length && out.at(-1)![1] === start! + k * slot!) out.at(-1)![1] += slot!;
        else out.push([start! + k * slot!, start! + (k + 1) * slot!, kind]);
      }
      return out;
    };
    for (const r of info.table.rows) {
      const row: ReplayData["rows"][number] = { name: r.name, prize: r.prize, spans: [] };
      if (slot) row.spans = [...merge(r.on!.filter((k) => !r.green?.includes(k)), "oni"), ...merge(r.green, "green"), ...merge(r.exit, "exit")];
      else if (r.from !== undefined) row.spans = [[start! + r.from * 20, e, "oni"]];
      else row.spans = r.spans!.map(([a, b, k]) => [start! + a * 20, start! + b * 20, k]);
      if (r.marks) row.marks = r.marks.map(([t, m]) => [start! + t * 20, m]);
      rows.push(row);
    }
    if (start === null) for (const r of info.table.rows) rows.find((e) => e.name === r.name)!.spans = [...merge(r.on, "oni"), ...merge(r.exit, "exit")];
  } else if (info.arena) {
    // 試合に出ていた時間。得点の多い順で、見ていただけの人は最後
    const played = matches.map((m) => matchTeams(m, visible, [x0, y0, z0]));
    visible.forEach((p, i) => {
      p.goals = played.reduce((sum, m) => sum + m.goals.filter((g) => g.at <= m.end && g.by.includes(i)).length, 0);
      const spans = played.flatMap(({ start, end, members }) => members.flatMap((m, team): ReadonlyArray<[number, number, SpanKind]> => (m.includes(i) ? [[start, end, (["red", "blue"] as const)[team]!]] : [])));
      rows.push({ name: p.name, spans });
    });
    const goals: ReadonlyMap<string, number> = new Map(visible.map((p) => [p.name, p.goals!]));
    rows.sort((a, b) => Number(b.spans.length > 0) - Number(a.spans.length > 0) || goals.get(b.name)! - goals.get(a.name)! || a.name.localeCompare(b.name));
  } else {
    for (const p of visible.filter((p) => p.seen > 0 || p.oni.length)) rows.push({ name: p.name, spans: p.oni.map(([a, b]) => [a, b, "oni"]) });
    // 早く鬼になった順。鬼にならなかった人は最後
    rows.sort((a, b) => (a.spans[0]?.[0] ?? Infinity) - (b.spans[0]?.[0] ?? Infinity) || a.name.localeCompare(b.name));
  }

  /** 頂上に着いた [時刻, 名前]。順位のとおりに並ぶ */
  const arrivals = (info.race ?? []).map(({ name, start, goal, prize }, i): [at: number, name: string] => {
    const row = rows.find((r) => r.name === name);
    if (!row) throw new Error(`${name} が録画にいません`);
    Object.assign(row, { prize, spans: [[start, goal, "climb"]], marks: [[goal, String(i + 1)]] });
    return [goal, name];
  });
  if (arrivals.length) rows.sort((a, b) => (a.marks?.[0]![0] ?? Infinity) - (b.marks?.[0]![0] ?? Infinity) || a.name.localeCompare(b.name));

  // 映っていない人は UUID が分からないので、名前から探しておく
  for (const row of rows) {
    const uuid = visible.some((p) => p.name === row.name) ? undefined : uuidByName(row.name);
    if (uuid) row.uuid = uuid;
  }

  // 画面の中の「鬼」の札。表が 1 秒単位ならそのまま、20 秒や 30 秒ごとの表なら頭の印のほうが細かく分かる
  if (info.table?.oniLog) {
    type Turn = { name: string; from: number; to: number };
    const slots: (Turn | null)[] = [null, null];
    const spans: Turn[] = [];
    info.table.oniLog.forEach(([t, k, name], n) => {
      const from = n < 2 ? 0 : t;
      if (slots[k]) slots[k].to = from;
      spans.push((slots[k] = { name, from, to: ticks }));
    });
    for (const p of visible) p.tags = spans.filter((s) => s.name === p.name).map((s) => [s.from, s.to]);
  } else if (!info.table || info.table.slot) for (const p of visible) p.tags = p.oni;
  else for (const p of visible) p.tags = (rows.find((r) => r.name === p.name)?.spans ?? []).filter(([, , k]) => k === "oni").map(([a, b]) => [a, b]);

  const order: ReadonlyMap<string, number> = new Map(rows.map((r, i) => [r.name, i]));
  visible.sort((a, b) => (order.get(a.name) ?? 999) - (order.get(b.name) ?? 999));

  const versus = matches.map((m) => matchTeams(m, visible, [x0, y0, z0]));

  // ---- 動き
  const parts: Buffer[] = [];
  const list: ReplayPlayer[] = [];
  for (const p of visible) {
    const textures = p.profiles.find((e) => e.textures)?.textures;
    const skin = await saveSkin(textures);
    const own = rec.players.get(p.profiles[0]!.uuid)!;
    const worn = async (log: Log<string>, add: (text: string) => Promise<number> = item): Promise<Log<number>> => {
      const out: Log<number> = [];
      for (const [t, v] of log) {
        if (t > ticks) break;
        const k = v === "" ? -1 : await add(v);
        if ((out.at(-1)?.[1] ?? -1) !== k) out.push([t, k]);
      }
      return out;
    };
    const wear: Partial<Pick<ReplayPlayer, "chest" | "legs" | "feet" | "hand" | "offhand">> = {};
    for (const k of ["chest", "legs", "feet"] as const) {
      const log = await worn(own[k]);
      if (log.length) wear[k] = log;
    }
    for (const k of ["hand", "offhand"] as const) {
      const log = await worn(own[k], heldItem);
      if (log.length) wear[k] = log;
    }
    // スキンの表示設定で、マントや上着を隠している人もいる
    const shown = own.parts.filter(([t]) => t <= ticks).at(-1)?.[1] ?? 127;
    const cape = shown & 1 && textures ? await loadCape(textures, CACHE) : undefined;
    list.push({
      name: p.name,
      uuid: p.uuid,
      ...(p.local ? { local: true } : {}),
      ...(skin ? { skin: skin.file, slim: skin.slim } : {}),
      ...(cape ? { cape: await saveGear(await decode(cape.png)) } : {}),
      ...((shown | 1) === 127 ? {} : { hidden: ~shown & 126 }),
      ...(own.arm.at(-1)?.[1] === 0 ? { lefty: true } : {}),
      head: await worn(p.head),
      ...wear,
      oni: p.tags,
      ...(p.team?.length ? { team: p.team } : {}),
    });
    const place = (values: Float64Array, offset: number) => pack(values.map((v) => v - offset), p.a.f, FINE.place, p.local ? 0 : 0.05);
    const angle = (values: Float64Array) => pack(values, p.a.f, FINE.angle, p.local ? 0 : 0.5);
    parts.push(place(p.a.x, x0), place(p.a.y, y0), place(p.a.z, z0), angle(turn(p.a.yaw)), angle(p.a.pitch), Buffer.from(p.a.f));
  }

  // ---- 落ちたアイテム
  const inside = (x: number, y: number, z: number) => x >= x0 && x < x1 && z >= z0 && z < z1 && y >= y0 && y < y0 + NY;
  const drops: ReplayData["drops"] = [];
  for (const d of rec.drops) {
    const [, ...place] = d.p[0]!;
    if (!d.item || d.dimension !== dimension || d.t0 > ticks || !inside(...place) || d.t1 - d.t0 < 5) continue;
    const p: ReplayData["drops"][number]["p"] = [];
    for (const [t, x, y, z] of d.p) {
      const v: [number, number, number, number] = [t, round(x - x0), round(y - y0), round(z - z0)];
      const o = p.at(-1);
      if (o && Math.hypot(o[1] - v[1], o[2] - v[2], o[3] - v[3]) < 0.1) continue;
      // 止まっていたものが動き出すときは、動き出す直前の位置も残す
      if (o && t - o[0] > 3) p.push([t - 1, o[1], o[2], o[3]]);
      p.push(v);
    }
    drops.push({ i: await item(rec.describe(d.item)), n: d.item.count, t0: d.t0, t1: Math.min(d.t1, ticks), p });
  }
  const usefulDrops = drops.length > 600 ? drops.sort((a, b) => b.t1 - b.t0 - (a.t1 - a.t0)).slice(0, 600) : drops;

  // ---- チャット
  const chat: ReplayData["chat"] = [];
  for (const c of rec.chat) {
    const l = c[0] <= ticks && chatLine(c);
    if (l) chat.push(l);
  }

  // ---- 書き出し
  atlas.layout();
  const out = path.join(OUT, String(no));
  fs.mkdirSync(out, { recursive: true });
  const finished = palette.map((e) => blocks.finish(e));
  const finishedItems = items.map(({ at, use, ...e }) => {
    const f: Omit<ItemDraft, "at" | "quads"> = blocks.finish(e)!;
    if (use! >= 0) f.use = use;
    if (at?.tile !== undefined) f.ti = at.tile;
    else if (at) f.ts = [at.sheet.x, at.sheet.y];
    return f;
  });
  const flat = (quads: ReadonlyArray<Flat>, uv: (tile: number, s: number, t: number, range: [from: number, to: number]) => ReadonlyArray<number>) => quads.flatMap(([shade, tile, pts, range]) => [shade, ...pts.flatMap(([x, y, z, s, t]) => [x!, y!, z!, ...uv(tile, s!, t!, range!).map((v) => round(v, 100))])]);
  let maps: ReadonlyArray<number> | undefined;
  if (mapIds.length) {
    const per = Math.ceil(Math.sqrt(mapIds.length));
    const [w, h] = [per * 128, Math.ceil(mapIds.length / per) * 128];
    const img = Buffer.alloc(w * h * 4);
    mapIds.forEach((id, k) => {
      const m = rec.maps.get(id)!;
      for (let i = 0; i < 16384; i++) {
        const c = MAP_COLORS[m[i]! >> 2] ?? 0;
        if (m[i]! < 4) continue;
        const o = ((Math.floor(k / per) * 128 + (i >> 7)) * w + (k % per) * 128 + (i & 127)) * 4;
        const s = MAP_SHADES[m[i]! & 3]!;
        img[o] = (((c >> 16) & 255) * s) / 255;
        img[o + 1] = (((c >> 8) & 255) * s) / 255;
        img[o + 2] = ((c & 255) * s) / 255;
        img[o + 3] = 255;
      }
    });
    fs.writeFileSync(path.join(out, "maps.webp"), await sharp(img, { raw: { width: w, height: h, channels: 4 } }).webp({ lossless: true, effort: 6 }).toBuffer());
    maps = flat(mapQuads, (k, s, t) => [((k % per) + s) * 128, (Math.floor(k / per) + t) * 128]);
  }
  const png = await atlas.png();
  fs.writeFileSync(path.join(out, "blocks.webp"), await sharp(png).webp({ lossless: true, exact: true, effort: 6 }).toBuffer());
  fs.writeFileSync(path.join(out, "world.bin"), gz(Buffer.concat([Buffer.from(look.buffer, look.byteOffset, look.byteLength).filter((_, i) => i % 2 === 0), Buffer.from(look.buffer, look.byteOffset, look.byteLength).filter((_, i) => i % 2 === 1), grid])));
  fs.writeFileSync(path.join(out, "tracks.bin"), gz(Buffer.concat(parts)));

  const data = {
    version: 1,
    no,
    minecraft: rec.meta.version_string,
    recorder: local?.name,
    startedAt: startOf(rec.meta.name, rec.zip.entries.get("metadata.json")!.saved, rec.ticks),
    ticks,
    origin: [x0, y0, z0],
    size: [NX, NY, NZ],
    games,
    note: info.note,
    ...(versus.length ? { versus } : {}),
    ...(info.underground ? { underground: true } : {}),
    ...(info.table?.slot && info.table.start === null ? { slot: info.table.slot, slots: 30 } : {}),
    rows,
    players: list,
    items: finishedItems,
    drops: usefulDrops,
    ...(falls.length
      ? { falls: falls.map(({ t0, t1, p, state }) => [index.get(single.get(state)!), Math.floor(p[0]![1]) - x0, Math.floor(p[0]![3]) - z0, t0, Math.min(t1, ticks) - t0, ...thin(p.map(([t, , y]) => [t - t0, round(y - y0)])).flat()]) }
      : {}),
    ...(arrivals.length ? { arrivals: arrivals.map(([t, name]) => [t, list.findIndex((p) => p.name === name)]) } : {}),
    ...(info.view ? { view: info.view.map((v, i) => v - ([x0, y0, z0][i] ?? 0)) } : {}),
    chat,
    horns: rec.horns.filter(([t]) => t <= ticks),
    palette: [...index.keys()].map((v) => finished[v]),
    events: changes.map(([t, i, v]) => [t, i, index.get(v)]),
    biome: { dims: [bx, bz, by], tint: tints, names },
    sky: skyOf(rec, ticks, dimension, names[0]),
    fireworks: fireworksOf(rec, ticks, dimension, [x0, y0, z0], [NX, NY, NZ]),
    atlas: { w: atlas.w, h: atlas.h, cell: CELL, pad: PAD, per: PER, white, gside },
    ...(maps ? { maps: { w: Math.ceil(Math.sqrt(mapIds.length)) * 128, h: Math.ceil(mapIds.length / Math.ceil(Math.sqrt(mapIds.length))) * 128, q: maps } } : {}),
    ...(frameQuads.length ? { frames: flat(frameQuads, (tile, s, t, [a, b]) => atlas.uv({ tile }, (a + s * (b - a)) * 16, (a + t * (b - a)) * 16)) } : {}),
    ...(paintings.length
      ? { paintings: { back: atlas.uv({ tile: paintingBack! }, 0, 0), list: paintings.map(({ at, sheet }) => [...at, sheet.x, sheet.y, sheet.img.w, sheet.img.h]) } }
      : {}),
    ...(info.film ? { video: filmOf(no, info.film, [x0, y0, z0], visible.flatMap(({ name, a }, i) => (arrivals.some((e) => e[1] === name) ? [{ i, a, climb: rows.find((r) => r.name === name)!.spans[0]! }] : [])), arrivals.length ? games[0]!.end : 0) } : {}),
    ...(video
      ? { video: { off: video.off, len: video.len, shots: video.shots.map(({ player, with: others = [], a, b, panes }) => ({ a, b, cast: [player, ...others].map((name) => list.findIndex((p) => p.name === name)), panes })) } }
      : {}),
  };
  fs.writeFileSync(path.join(out, "data.bin"), gz(JSON.stringify(data)));
  const bytes = fs.readdirSync(out).reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0);
  console.log(
    `${nameOf(no)} ${rec.meta.version_string} ${(ticks / 1200).toFixed(1)}分 ${NX}x${NY}x${NZ} (${dimension.replace("minecraft:", "")}) 参加者 ${list.length}/${rows.length} ` +
      `見た目 ${alive.size} 変化 ${changes.length} 絵 ${mapIds.length}+${frameQuads.length} 絵画 ${paintings.length} 落とし物 ${usefulDrops.length} チャット ${chat.length} アイテム ${items.length} ${(bytes / 1e6).toFixed(2)}MB` +
      (blocks.missing.size ? `\n  見つからない: ${[...blocks.missing].slice(0, 8).join(", ")}` : "") +
      (rec.warnings.size ? `\n  注意: ${[...rec.warnings].map(([m, c]) => `${m} x${c}`).join(", ")}` : "") +
      (rows.some((r) => !list.some((p) => p.name === r.name)) ? `\n  録画にいない: ${rows.filter((r) => !list.some((p) => p.name === r.name)).map((r) => r.name).join(", ")}` : ""),
  );
}

const numbers = process.argv.slice(2).map((v) => (EVENTS[v] ? v : Number(v)));
if (numbers.length === 1) await convert(numbers[0]!);
else {
  // 1 回ずつ別のプロセスで、同時に進める
  const queue: No[] = numbers.length ? numbers : [...[...sessions.keys()].filter((no) => typeof no === "number").sort((a, b) => a - b), ...Object.keys(EVENTS)];
  let failed = 0;
  const work = async () => {
    for (let no = queue.shift(); no !== undefined; no = queue.shift()) {
      await new Promise<void>((done) =>
        execFile(process.execPath, ["--max-old-space-size=4096", import.meta.filename, String(no)], { maxBuffer: 1e8 }, (error, stdout, stderr) => {
          process.stdout.write(stdout);
          if (error) {
            failed++;
            console.error(`${nameOf(no)} 失敗: ${stderr.split("\n").slice(0, 8).join("\n")}`);
          }
          done();
        }),
      );
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(5, os.availableParallelism() - 2)) }, work));
  if (failed) process.exitCode = 1;
}
