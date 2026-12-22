// リプレイのデータ (scripts/replay/convert.mjs が public/replay/<回>/ に書き出したもの) を読む

export type SpanKind = "oni" | "touch" | "green" | "exit" | "task";

export interface PaletteEntry {
  /** f: 立方体, t: 透ける立方体, l: 葉, w: 水と溶岩, b: それ以外の形 */
  k: "f" | "t" | "l" | "w" | "b";
  n: string;
  c: number[];
  e?: 1;
  a?: 1;
  /** 光の強さ */
  lv?: number;
  /** 水と溶岩の高さ */
  h?: number;
  /** 水に浸かっている */
  wl?: 1;
  /** 面ごとのタイル。-1 は草の側面 */
  tx?: number[];
  /** 面ごとの色付け。1 草, 2 葉, 3 水, 4 tf の色 */
  tm?: number[];
  tf?: number[];
  /** 面の一覧: [向き, (x, y, z, u, v) x 4] の繰り返し */
  q?: number[];
  /** 面ごとの、隣がふさがっていたら省ける向き */
  qc?: number[];
  qt?: (number | number[])[];
}

export interface Item {
  id: string;
  n: string;
  l?: string;
  k: "block" | "helmet" | "glasses" | "head" | "lamp";
  c?: string;
  skin?: string;
  tb?: number[];
  tm?: (number | number[])[];
  ti?: number;
}

/** 動画の 1 カット */
export interface Shot {
  a: number;
  b: number;
  /** 動画と見くらべて合わせたカメラ。画面を分けているカットでは複数 */
  panes?: Pane[];
  /** panes ではなく、変更前の位置を使う */
  use?: "before";
  // ここから下は変更前の位置
  s: number;
  f?: number;
  /** [tick, x, y, z, yaw, pitch, fov] */
  pose?: number[][];
  cam?: number[][];
}

/** 動画の枠は 640 x 360 として表す */
export interface Pane {
  /** 画面を分けているときの範囲 [左, 右, 上, 下] */
  r?: [number, number, number, number];
  /** [縦の画角, 中心の右へのずれ, 中心の下へのずれ]。動画は切り抜きや拡大がされているので、カットごとに違う */
  lens: [number, number, number];
  /** [tick, x, y, z, yaw, pitch] */
  keys: number[][];
}

export interface ReplayData {
  no: number;
  minecraft: string;
  recorder?: string;
  ticks: number;
  origin: [number, number, number];
  size: [number, number, number];
  games: { start: number; end: number; label?: string }[];
  note: string;
  /** 会場が地下 */
  underground?: true;
  /** 録画と時間を合わせられない表のとき、1 枠の長さと数 */
  slot?: number;
  slots?: number;
  rows: { name: string; prize?: number; spans: [number, number, SpanKind][]; marks?: [number, string][] }[];
  players: { name: string; local?: true; skin?: string; slim?: boolean; head: [number, number][]; oni: [number, number][] }[];
  items: Item[];
  drops: { i: number; n: number; t0: number; t1: number; p: [number, number, number, number][] }[];
  chat: [number, string, string][];
  palette: (PaletteEntry | null)[];
  /** [tick, 場所, 種類] */
  events: [number, number, number][];
  biome: { dims: [number, number, number]; tint: number[][][] };
  atlas: { w: number; h: number; cell: number; pad: number; per: number; white: number; gside: number[] };
  maps?: { w: number; h: number; q: number[] };
  frames?: number[];
  video?: { off: number; len: number; shots: Shot[] };
}

export interface Track {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  yaw: Float32Array;
  pitch: Float32Array;
  /** 1 見えている, 2 しゃがみ, 4 はう・寝る, 8 座る */
  flags: Uint8Array;
}

export interface Replay {
  data: ReplayData;
  world: Uint16Array;
  biome: Uint8Array;
  tracks: Track[];
}

/** gzip を自分で展開する (配信の途中で展開されていたら、そのまま使う) */
const unpack = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

export async function loadReplay(base: string, progress: (bytes: number) => void): Promise<Replay> {
  let total = 0;
  const get = async (name: string) => {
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
  const [json, worldBytes, trackBytes] = await Promise.all([get("data.bin"), get("world.bin"), get("tracks.bin")]);
  const data = JSON.parse(new TextDecoder().decode(json)) as ReplayData;

  const cells = data.size[0] * data.size[1] * data.size[2];
  const world = new Uint16Array(cells);
  for (let i = 0; i < cells; i++) world[i] = worldBytes[i]! | (worldBytes[cells + i]! << 8);

  // 位置と向きは、1 つ前との差が下位・上位のバイトに分けて並んでいる
  const n = data.ticks + 1;
  let o = 0;
  const column = (scale: number) => {
    const out = new Float32Array(n);
    let v = 0;
    for (let i = 0; i < n; i++) {
      v += ((trackBytes[o + i]! | (trackBytes[o + n + i]! << 8)) << 16) >> 16;
      out[i] = v / scale;
    }
    o += n * 2;
    return out;
  };
  const tracks = data.players.map(() => {
    const t: Track = { x: column(32), y: column(32), z: column(32), yaw: column(10), pitch: column(10), flags: trackBytes.subarray(o, o + n) };
    o += n;
    return t;
  });
  return { data, world, biome: worldBytes.subarray(cells * 2), tracks };
}
