// 地上絵博物館の地図 (/map-art/?view=map) と、一覧の絵。隠れ鬼の 3D リプレイのデータから、ビルドのときに、階ごとの間取りと、額縁とその中の絵の場所を取り出す
import fs from "node:fs";
import zlib from "node:zlib";
import type { MuseumFloor, MuseumWork } from "../data/map-art-museum.ts";
import type { ReplayData } from "../replay/data.ts";

/** 地図に出す範囲 [ブロック]。上が北 */
export const MUSEUM_AREA = { x: 3164, z: -2047, width: 67, height: 57 } as const;

/** 額縁の面の向き */
export type Side = "north" | "south" | "west" | "east" | "up" | "down";

export interface Frame {
  x: number;
  y: number;
  z: number;
  side: Side;
  /** maps.webp の中の、絵の左上 [px]。絵は 128 x 128 */
  image: [x: number, y: number];
  /** 額縁の中で、上下を逆さにしている */
  turned: boolean;
}

/** 絵を並べた maps.webp の、URL と大きさ [px] */
export interface Sheet {
  url: string;
  width: number;
  height: number;
}

/** 額縁の中の絵。写真ではなく、ゲームの地図の 1 画素が 1 画素 */
export interface Picture {
  /** 絵を読む maps.webp */
  sheet: Sheet;
  /** 絵 1 枚ずつの、maps.webp の中の場所。左上から右へ、columns 枚ごとに下の段 */
  images: ReadonlyArray<[x: number, y: number]>;
  columns: number;
  turned: boolean;
}

/** 階の地図に置く、地上絵の印。長さは、地図の左上からのブロックの数 */
export interface Pin extends Picture {
  work: MuseumWork;
  /** 額縁のあるところ。左右と上下の端 */
  frame: { left: number; top: number; right: number; bottom: number };
  /** 絵。中心と大きさ */
  x: number;
  y: number;
  width: number;
  height: number;
}

const replays = new Map<number, { data: ReplayData; world: Uint8Array }>();

const readReplay = (no: number) => {
  const read = (name: string) => zlib.gunzipSync(fs.readFileSync(`public/replay/${no}/${name}`));
  const known = replays.get(no);
  if (known) return known;
  const data: ReplayData = JSON.parse(read("data.bin").toString());
  const replay = { data, world: read("world.bin") };
  replays.set(no, replay);
  return replay;
};

const sheetOf = (no: number): Sheet => {
  const { maps } = readReplay(no).data;
  return { url: `/replay/${no}/maps.webp`, width: maps?.w ?? 0, height: maps?.h ?? 0 };
};

/** 隠れ鬼ではない録画から取り出した額縁 */
export const recordedFrames = (date: string): { sheet: Sheet; frames: ReadonlyArray<Frame> } => {
  const { width, height, frames }: { width: number; height: number; frames: ReadonlyArray<Frame> } = JSON.parse(fs.readFileSync(`public/museum/${date}/frames.json`, "utf8"));
  return { sheet: { url: `/museum/${date}/maps.webp`, width, height }, frames };
};

/** 地図の入った額縁。data.bin には描くための四角形で入っているので、ブロックの座標と向きに戻す */
export const framesOf = (no: number): ReadonlyArray<Frame> => {
  const { maps, origin } = readReplay(no).data;
  const q = maps?.q ?? [];
  return Array.from({ length: q.length / 21 }, (_, i) => {
    // 角は [x, y, z, 絵の中の x, y]。絵の左上・左下・右下・右上の順
    const corners = [0, 1, 2, 3].map((k) => q.slice(i * 21 + 1 + k * 5, i * 21 + 6 + k * 5));
    const values = (axis: number) => corners.map((c) => c[axis]!);
    const center = [0, 1, 2].map((axis) => values(axis).reduce((a, b) => a + b) / 4);
    const flat = [0, 1, 2].findIndex((axis) => Math.max(...values(axis)) === Math.min(...values(axis)));
    // 額縁は、ブロックの中の、壁の側に寄っている
    const positive = center[flat]! % 1 < 0.5;
    const [x, y, z] = center.map((v, axis) => Math.floor(v) + origin[axis]!);
    return {
      x: x!,
      y: y!,
      z: z!,
      side: ([["west", "east"], ["down", "up"], ["north", "south"]] as const)[flat]![positive ? 1 : 0]!,
      image: [Math.min(...values(3)), Math.min(...values(4))],
      turned: flat !== 1 && corners[0]![1]! < center[1]!,
    };
  });
};

/** その地上絵の額縁か */
export const holds = ({ from, to = from }: MuseumWork, { x, y, z }: Pick<Frame, "x" | "y" | "z">): boolean =>
  [x, y, z].every((v, i) => v >= Math.min(from[i]!, to[i]!) && v <= Math.max(from[i]!, to[i]!));

const DIRECTION: Readonly<Record<Side, readonly [x: number, z: number]>> = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0], up: [1, 0], down: [1, 0] };
/** 絵 1 枚の印の大きさと、印どうしの間 [ブロック] */
const PIN_SIZE = 5;
const PIN_GAP = 0.5;

/** その地上絵の額縁を、正面から見て左上から並べたもの */
const framesFor = ({ replay }: MuseumFloor, work: MuseumWork) => {
  const no = work.guessedFrom ?? replay;
  const source = work.recording ? recordedFrames(work.recording) : { sheet: sheetOf(no), frames: framesOf(no) };
  const frames = source.frames.filter((f) => holds(work, f));
  const first = frames[0];
  if (!first) throw new Error(`地上絵 ${work.no} の額縁が、${work.recording ? `${work.recording} の録画` : `第${no}回のリプレイ`}にありません`);
  // 床の額縁は北を上にする
  const across = (f: Frame) => (f.side === "north" ? -f.x : f.side === "east" ? -f.z : f.side === "west" ? f.z : f.x);
  const down = (f: Frame) => (f.side === "up" || f.side === "down" ? f.z : -f.y);
  frames.sort((a, b) => down(a) - down(b) || across(a) - across(b));
  const picture: Picture = { sheet: source.sheet, images: frames.map((f) => f.image), columns: new Set(frames.map(across)).size, turned: first.turned };
  return { frames, side: first.side, picture };
};

/** 一覧に出す絵。同じ絵を並べているものは 1 枚だけにする */
const singlePictureOf = (floor: MuseumFloor, work: MuseumWork): Picture => {
  const { picture } = framesFor(floor, work);
  return work.copies ? { ...picture, images: picture.images.slice(0, 1), columns: 1 } : picture;
};

/** 地上絵の番号 → 一覧に出す絵。額縁が見つかったものだけ */
export const museumPictures = (floors: ReadonlyArray<MuseumFloor>): ReadonlyMap<number, Picture> =>
  new Map(floors.flatMap((floor) => floor.works.map((work) => [work.no, singlePictureOf(floor, work)] as const)));

/** 地上絵の番号 → その地上絵のページに出す絵。同じものを並べているところに、少しだけ違う絵があれば、それも出す */
export const museumVariants = (floors: ReadonlyArray<MuseumFloor>): ReadonlyMap<number, ReadonlyArray<Picture>> =>
  new Map(floors.flatMap((floor) => floor.works.map((work): [number, ReadonlyArray<Picture>] => {
    const { picture } = framesFor(floor, work);
    if (!work.copies) return [work.no, [picture]];
    const images: ReadonlyMap<string, [x: number, y: number]> = new Map(picture.images.map((image) => [image.join(), image] as const));
    return [work.no, [...images.values()].map((image) => ({ ...picture, images: [image], columns: 1 }))];
  })));

const pinOf = (floor: MuseumFloor, work: MuseumWork): Pin => {
  const { frames, side, picture } = framesFor(floor, work);
  const { columns } = picture;
  const rows = frames.length / columns;
  const width = PIN_SIZE * Math.sqrt(columns / rows);
  const height = PIN_SIZE * Math.sqrt(rows / columns);

  const [xs, zs] = [frames.map((f) => f.x - MUSEUM_AREA.x), frames.map((f) => f.z - MUSEUM_AREA.z)];
  const frame = { left: Math.min(...xs), top: Math.min(...zs), right: Math.max(...xs) + 1, bottom: Math.max(...zs) + 1 };
  // 絵は、額縁の前に置く
  const [dx, dz] = DIRECTION[side];
  return {
    ...picture,
    work,
    frame,
    x: (frame.left + frame.right) / 2 + dx * ((frame.right - frame.left + width) / 2 + 0.6),
    y: (frame.top + frame.bottom) / 2 + dz * ((frame.bottom - frame.top + height) / 2 + 0.6),
    width,
    height,
  };
};

interface Box {
  /** 中心 */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** a が b と重なっているとき、離すのに a を動かす [x, y]。動かす距離の短いほうへ */
const apart = (a: Box, b: Box, gap: number): [number, number] => {
  const x = (a.width + b.width) / 2 + gap - Math.abs(a.x - b.x);
  const y = (a.height + b.height) / 2 + gap - Math.abs(a.y - b.y);
  if (x <= 0 || y <= 0) return [0, 0];
  return x < y ? [a.x < b.x ? -x : x, 0] : [0, a.y < b.y ? -y : y];
};

const boxOf = ({ left, top, right, bottom }: Pin["frame"]): Box => ({ x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top });

/** 階の印。重なった絵は、少しずつ押し合って離す。額縁は動かさず、絵のほうがよける */
export const pinsOf = (floor: MuseumFloor): ReadonlyArray<Pin> => {
  const pins = floor.works.map((work) => pinOf(floor, work));
  for (let step = 0; step < 1000; step++) {
    // 並んでいる順が入れ替わらないように、全部の押す力を足してから、少しだけ動かす
    const moves = pins.map((a) => {
      const pushes = [...pins.filter((b) => b !== a).map((b) => apart(a, b, PIN_GAP)), ...pins.map((b) => apart(a, boxOf(b.frame), 0.1))];
      return [0, 1].map((axis) => pushes.reduce((sum, push) => sum + push[axis]!, 0) * 0.1);
    });
    for (const [i, a] of pins.entries()) {
      a.x = Math.min(MUSEUM_AREA.width - a.width / 2, Math.max(a.width / 2, a.x + moves[i]![0]!));
      a.y = Math.min(MUSEUM_AREA.height - a.height / 2, Math.max(a.height / 2, a.y + moves[i]![1]!));
    }
  }
  return pins;
};

const chunk = (type: string, body: Buffer): Buffer => {
  const data = Buffer.concat([Buffer.from(type, "latin1"), body]);
  const [length, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(body.length);
  crc.writeUInt32BE(zlib.crc32(data));
  return Buffer.concat([length, data, crc]);
};

/** 透明度付きの画素を PNG にする */
const pngOf = (width: number, height: number, pixels: Buffer): Buffer => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // 1 色 8 ビットの RGBA
  header.set([8, 6, 0, 0, 0], 8);
  // 行の先頭の 0 は、画素をそのまま書いているという印
  const rows = Array.from({ length: height }, (_, y) => Buffer.concat([Buffer.from([0]), pixels.subarray(y * width * 4, (y + 1) * width * 4)]));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

/** 切った高さから何ブロック下までを、その階の床として描くか */
const DEPTH = 5;

/**
 * 階の間取り。1 ブロックが 1 画素の PNG の data URL。
 * cut の高さで横に切って上から見た絵で、切り口 (壁) は暗く、床は低いほど少し暗くする。床の無いところは透明
 */
export const floorPlan = ({ replay, cut }: MuseumFloor): string => {
  const { data, world } = readReplay(replay);
  const [sizeX, sizeY, sizeZ] = data.size;
  const [originX, originY, originZ] = data.origin;
  const cells = sizeX * sizeY * sizeZ;
  const blockAt = (x: number, y: number, z: number) => {
    const [i, j, k] = [x - originX, y - originY, z - originZ];
    if (i < 0 || i >= sizeX || j < 0 || j >= sizeY || k < 0 || k >= sizeZ) return null;
    const cell = (j * sizeZ + k) * sizeX + i;
    return data.palette[world[cell]! | (world[cells + cell]! << 8)] ?? null;
  };
  const { x: left, z: top, width, height } = MUSEUM_AREA;
  const pixels = Buffer.alloc(width * height * 4);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      for (let depth = 0; depth <= DEPTH; depth++) {
        const block = blockAt(left + column, cut - depth, top + row);
        if (!block) continue;
        const wall = depth === 0 && block.k === "f";
        const light = wall ? 0.4 : 1.1 - 0.08 * depth;
        pixels.set([...block.c.slice(0, 3).map((c) => Math.min(255, Math.round(c * light))), 255], (row * width + column) * 4);
        break;
      }
    }
  }
  return `data:image/png;base64,${pngOf(width, height, pixels).toString("base64")}`;
};
