// リプレイのデータ (scripts/replay/convert.ts が public/replay/<回>/ に書き出したもの) を読む

import type { Cue } from "./cue.ts";
import type { Tune } from "./music/list.ts";

export type SpanKind = "oni" | "touch" | "green" | "exit" | "task" | "red" | "blue" | "climb";

export interface PaletteEntry {
  /** f: 立方体, t: 透ける立方体, l: 葉, w: 水と溶岩, b: それ以外の形 */
  k: "f" | "t" | "l" | "w" | "b";
  n: string;
  c: ReadonlyArray<number>;
  e?: 1;
  a?: 1;
  /** 光の強さ */
  lv?: number;
  /** 水と溶岩の高さ */
  h?: number;
  /** 水に浸かっている */
  wl?: 1;
  /** 面ごとのタイル。-1 は草の側面 */
  tx?: ReadonlyArray<number>;
  /** 面ごとの色付け。1 草, 2 葉, 3 水, 4 tf の色 */
  tm?: ReadonlyArray<number>;
  tf?: ReadonlyArray<number>;
  /** 面の一覧: [向き, (x, y, z, u, v) x 4] の繰り返し */
  q?: ReadonlyArray<number>;
  /** 面ごとの、隣がふさがっていたら省ける向き */
  qc?: ReadonlyArray<number>;
  qt?: ReadonlyArray<number | ReadonlyArray<number>>;
}

export interface Item {
  id: string;
  n: string;
  l?: string;
  k: "block" | "helmet" | "armor" | "elytra" | "glasses" | "head" | "lamp";
  /** 防具とエリトラの、身に着けたときのテクスチャ (public/replay/gear/) */
  gear?: string;
  skin?: string;
  /** 立方体の、面ごとのタイルと色 */
  tb?: ReadonlyArray<number>;
  tm?: ReadonlyArray<number | ReadonlyArray<number>>;
  /** 絵のタイル。16 x 16 でないものは、まとめた画像の中の左上の位置 */
  ti?: number;
  ts?: [number, number];
  /** 絵の、行ごとの透けていないところ (左の画素が下の桁) */
  m?: ReadonlyArray<number>;
  /** それ以外の形。PaletteEntry の q と同じ */
  q?: ReadonlyArray<number>;
  qt?: ReadonlyArray<number | ReadonlyArray<number>>;
  /** 手に持ったときの置き方 [右手, 左手 (無ければ右手と左右対称)]。それぞれ [回転 x, y, z, ずれ x, y, z, 大きさ x, y, z] */
  hold?: ReadonlyArray<ReadonlyArray<number>>;
  /** 使っているあいだの見た目 (アイテムの番号) */
  use?: number;
}

/** 動画や自動カメラの 1 カット */
export interface Shot {
  a: number;
  b: number;
  /** 動画では、見くらべて合わせたカメラ。画面を分けているカットでは複数 */
  panes: ReadonlyArray<Pane>;
  /** 自動カメラが写しているもの */
  who?: string;
  /** 写している人 (players の番号)。いちばん見せたい人が先。全体を写すカットでは空 */
  cast?: ReadonlyArray<number>;
  /** 長く回しているカットで、写している人の移り変わり [時刻, 人]。cast の代わり */
  casts?: ReadonlyArray<[number, ReadonlyArray<number>]>;
  /** その人の目線のカットなら、その人 (体を消す) */
  eye?: number;
  /** 壁の向こうの人も、枠と名札で見せる */
  glow?: true;
  /** 屋根を外して中を見せる。この高さより上を描かない */
  clip?: number;
}

/** 音の割り振り。時刻はすべて tick */
export interface Score {
  /** この時刻から流す曲。空文字は、角笛を聞かせるために止める */
  tunes: [number, Tune | ""][];
  /** 自動カメラが追いかけを写しているあいだ (追いかけの曲にする) */
  action: [number, number][];
  /** 追いかけ [始まり, 終わり, 鬼, 追われている人] */
  chases: ReadonlyArray<[number, number, number, number]>;
  /** 鬼が見つけた瞬間 [時刻, 鬼, 見つかった人] */
  finds: ReadonlyArray<[number, number, number]>;
  /** チームの得点が入った時刻 */
  goals?: ReadonlyArray<number>;
  /** 角笛を鳴らす時刻。どの角笛かは ReplayData.horns を見る */
  horns: ReadonlyArray<[number, "start" | "end"]>;
}

/** 自動カメラのカット割りと音 (scripts/auto-camera.ts が camera.bin に書き出したもの) */
export interface Cuts {
  shots: ReadonlyArray<Shot>;
  score: Score;
}

/** 動画の枠は 640 x 360 として表す */
export interface Pane {
  /** 画面を分けているときの範囲 [左, 右, 上, 下] */
  r?: [number, number, number, number];
  /** [縦の画角, 中心の右へのずれ, 中心の下へのずれ]。動画は切り抜きや拡大がされているので、カットごとに違う */
  lens: [number, number, number];
  /** [tick, x, y, z, yaw, pitch] */
  keys: ReadonlyArray<ReadonlyArray<number>>;
  /** 途中で一気に寄る [始まり, 終わり, 寄ったあとの縦の画角] */
  zoom?: [from: number, to: number, fov: number];
}

export interface ReplayPlayer {
  /** 録画した日の名前とアカウント。いまのアカウントと違うことがある */
  name: string;
  uuid: string;
  local?: true;
  skin?: string;
  slim?: boolean;
  /** マントの絵 (public/replay/gear/) */
  cape?: string;
  /** スキンの表示設定で隠しているところ。2 上着, 4 左そで, 8 右そで, 16 左すそ, 32 右すそ, 64 帽子 */
  hidden?: number;
  /** 着けているものが変わった時刻と、アイテムの番号 (-1 は無し) */
  head: ReadonlyArray<[number, number]>;
  chest?: ReadonlyArray<[number, number]>;
  legs?: ReadonlyArray<[number, number]>;
  feet?: ReadonlyArray<[number, number]>;
  hand?: ReadonlyArray<[number, number]>;
  offhand?: ReadonlyArray<[number, number]>;
  /** 左利き */
  lefty?: true;
  oni: ReadonlyArray<[number, number]>;
  /** チームの上着を着ていた時間 [始まり, 終わり, チーム] */
  team?: ReadonlyArray<[number, number, Team]>;
}

/** 0: 赤チーム, 1: 青チーム */
export type Team = 0 | 1;

type Place = [x: number, y: number, z: number];

/** 2 チームで得点を争う試合 (第38回の闘技場)。人は players の番号 */
export interface Match {
  start: number;
  /** どちらかが先に決められた得点になった時刻 */
  end: number;
  winner: Team;
  /** 会場の得点のライトが消えた時刻 */
  reset?: number;
  members: [ReadonlyArray<number>, ReadonlyArray<number>];
  /** チームごとの、会場の得点のライトの並びのまんなか */
  lamps: [Place, Place];
  /** at: ライトが点いた時刻, jump: 穴に飛び込んだ時刻。勝ちが決まったあとの分も入っている */
  goals: ReadonlyArray<{ at: number; team: Team; by: ReadonlyArray<number>; jump: number }>;
}

export interface SkyData {
  /** 会場のバイオームの、昼の空の色と、地平線の色 */
  sky: number;
  fog: number;
  /** ゲーム内の時刻 [tick, 時刻 (1 日が 24000 で、0 が朝 6 時), 進んでいるか] */
  time: [number, number, number][];
  /** 雨と雷の強さ (0〜1) [tick, 値] */
  rain: ReadonlyArray<[number, number]>;
  thunder: ReadonlyArray<[number, number]>;
  /** ネザーとエンド。空がなく、どこを見ても霧の色 */
  still?: true;
}

export interface ReplayData {
  /** 隠れ鬼の回。ほかの催しでは、場所 (src/data/minecraft-places.json) の slug */
  no: number | string;
  minecraft: string;
  recorder?: string;
  /** 録画の始まりの日本時間 (scripts/replay/when.ts) */
  startedAt?: string;
  ticks: number;
  origin: [number, number, number];
  size: [number, number, number];
  games: ReadonlyArray<{ start: number; end: number; label?: string }>;
  note: string;
  versus?: ReadonlyArray<Match>;
  /** 会場が地下 */
  underground?: true;
  /** 録画と時間を合わせられない表のとき、1 枠の長さと数 */
  slot?: number;
  slots?: number;
  /** uuid は、録画に映っていない人のいまのアカウント */
  rows: { name: string; uuid?: string; prize?: number; spans: ReadonlyArray<[number, number, SpanKind]>; marks?: ReadonlyArray<[number, string]> }[];
  players: ReadonlyArray<ReplayPlayer>;
  items: ReadonlyArray<Item>;
  drops: { i: number; n: number; t0: number; t1: number; p: [number, number, number, number][] }[];
  /** 落ちていくブロック。[種類 (palette の番号), x, z, 落ち始めた時刻, 落ちていた長さ, 続けて [落ち始めてからの tick, 高さ] の繰り返し] */
  falls?: ReadonlyArray<ReadonlyArray<number>>;
  /** 競争で頂上に着いた [時刻, players の番号]。早い順 */
  arrivals?: ReadonlyArray<[number, number]>;
  /** はじめの全体の表示 [見ている先の x, y, z, 向き, 見下ろす角度 (度), 距離]。無ければ、参加者のいるところから決める */
  view?: [number, number, number, number, number, number];
  /** 空の色のもと。まだ取り出していない回には無い (scripts/replay/sky.ts) */
  sky?: SkyData;
  /** 打ち上げ花火 */
  fireworks?: {
    /** 花火の種類ごとの、星の並び [形, 色, 変わったあとの色, 尾を引くか, 点滅するか] */
    kinds: [shape: number, colors: ReadonlyArray<number>, fade: ReadonlyArray<number>, trail: number, twinkle: number][][];
    /** [打ち上げた時刻, 開くまでの時間, 種類, 打ち上げた x, y, z, 開いた x, y, z] */
    list: number[][];
  };
  chat: [number, string, string][];
  /** 録画に残っていた角笛の、時刻と音の番号 */
  horns?: ReadonlyArray<[number, number]>;
  palette: ReadonlyArray<PaletteEntry | null>;
  /** [tick, 場所, 種類] */
  events: ReadonlyArray<[number, number, number]>;
  biome: { dims: [number, number, number]; tint: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>> };
  atlas: { w: number; h: number; cell: number; pad: number; per: number; white: number; gside: ReadonlyArray<number> };
  maps?: { w: number; h: number; q: ReadonlyArray<number> };
  frames?: ReadonlyArray<number>;
  /** 絵画。list は [x, y, z, 向き, 幅, 高さ, テクスチャの中の x, y, 幅, 高さ]。向きは 2 北, 3 南, 4 西, 5 東。back は裏の絵の場所 */
  paintings?: { back: [number, number]; list: ReadonlyArray<ReadonlyArray<number>> };
  /** cues は、編集した動画の、動画の時刻との対応。無ければ、動画の先頭の時刻がページに書いてある */
  video?: { off: number; len: number; shots: ReadonlyArray<Shot>; cues?: ReadonlyArray<Cue> };
}

/** tracks.bin の細かさ。1 ブロックと 1 度を、いくつに分けて書くか */
export const FINE = { place: 64, angle: 10 };
/** tracks.bin で、位置と向きを必ず書く間隔 [tick]。あいだは補完して、そこからのずれを書く (小さなずれは書かずに 0 にする) */
export const COARSE = 4;

/**
 * 位置や向きの 1 列を、tracks.bin に並んでいる順にたどって元に戻す。COARSE ごとの値 (1 つ前との差) が先で、あいだの値は、間隔の広いものから順に並ぶ。
 * read は、その tick に書いてある数を返す。書くとき (scripts/replay/motion.ts) も同じものを使い、補完した値 guess から、書く数を決める
 */
export const trace = (n: number, scale: number, read: (tick: number, guess: number) => number): Float32Array => {
  const v = new Float32Array(n);
  let old = 0;
  for (let i = 0; i < n; i += COARSE) {
    old += read(i, old / scale);
    v[i] = old / scale;
  }
  for (let s = COARSE / 2; s >= 1; s /= 2) {
    for (let i = s; i < n; i += 2 * s) {
      const [a, b] = [v[i - s]!, v[i + s] ?? v[i - s]!];
      // 前後 2 つずつを通る 3 次の曲線
      const guess = i >= 3 * s && i + 3 * s < n ? (9 * (a + b) - v[i - 3 * s]! - v[i + 3 * s]!) / 16 : (a + b) / 2;
      v[i] = guess + read(i, guess) / scale;
    }
  }
  return v;
};

export interface Track {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  yaw: Float32Array;
  pitch: Float32Array;
  /** 1 見えている, 2 しゃがみ, 4 はう・寝る, 8 座る, 16 エリトラで飛ぶ, 32 手のものを使う, 64 使っているのは逆の手 */
  flags: Uint8Array;
}

export interface Replay {
  data: ReplayData;
  world: Uint16Array;
  biome: Uint8Array;
  tracks: ReadonlyArray<Track>;
}

/** gzip を自分で展開する (配信の途中で展開されていたら、そのまま使う) */
const unpack = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

export async function loadCuts(base: string): Promise<Cuts> {
  const res = await fetch(`${base}camera.bin`);
  if (!res.ok) throw new Error(`camera.bin (${res.status})`);
  const cuts: Cuts = JSON.parse(new TextDecoder().decode(await unpack(new Uint8Array(await res.arrayBuffer()))));
  return cuts;
}

/** base の下のファイルを読む関数を作る。progress には、読んだ量の合計を渡す */
export const reader = (base: string, progress: (bytes: number) => void) => {
  let total = 0;
  return async (name: string) => {
    const res = await fetch(base + name);
    if (!res.ok || !res.body) throw new Error(`${name} (${res.status})`);
    const parts: Uint8Array[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
      progress((total += value.length));
    }
    const all = new Uint8Array(size);
    let o = 0;
    for (const p of parts) {
      all.set(p, o);
      o += p.length;
    }
    return unpack(all);
  };
};

/** world.bin の、ブロックの番号。下位のバイトと上位のバイトに分けて並べてある */
export const readCells = (bytes: Uint8Array, [x, y, z]: ReplayData["size"]): Uint16Array => {
  const cells = x * y * z;
  const world = new Uint16Array(cells);
  for (let i = 0; i < cells; i++) world[i] = bytes[i]! | (bytes[cells + i]! << 8);
  return world;
};

export async function loadReplay(base: string, progress: (bytes: number) => void): Promise<Replay> {
  const get = reader(base, progress);
  const [json, worldBytes, trackBytes] = await Promise.all([get("data.bin"), get("world.bin"), get("tracks.bin")]);
  const data: ReplayData = JSON.parse(new TextDecoder().decode(json));

  const world = readCells(worldBytes, data.size);

  // 位置と向きの数は、符号をいちばん下の桁に移して、下位・中位・上位のバイトに分けて並べてある
  const n = data.ticks + 1;
  let o = 0;
  const column = (scale: number) => {
    let k = o;
    o += n * 3;
    return trace(n, scale, () => {
      const v = trackBytes[k]! | (trackBytes[k + n]! << 8) | (trackBytes[k + n * 2]! << 16);
      k++;
      return (v >>> 1) ^ -(v & 1);
    });
  };
  const tracks = data.players.map(() => {
    const t: Track = { x: column(FINE.place), y: column(FINE.place), z: column(FINE.place), yaw: column(FINE.angle), pitch: column(FINE.angle), flags: trackBytes.subarray(o, o + n) };
    o += n;
    return t;
  });
  return { data, world, biome: worldBytes.subarray(world.length * 2), tracks };
}
