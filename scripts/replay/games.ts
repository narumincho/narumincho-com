// 各回のゲームの始まりと終わり。鬼と賞金の表 (tables.json) がある回は、そちらに従う
import fs from "node:fs";
import path from "node:path";
import type { Cue } from "../../src/replay/cue.ts";
import type { LabyrinthData } from "../../src/labyrinth/data.ts";
import type { ReplayData, SpanKind } from "../../src/replay/data.ts";

/** ゲーム 1 つの時間 [tick]。end が無ければ、録画の終わりまで */
export interface Game {
  start: number;
  end: number | undefined;
  label?: string | undefined;
}

/** 記録の画像から写した表の 1 行 */
export interface TableRow {
  name: string;
  prize?: number;
  /** 鬼だった枠・鬼でも賞金が加算された枠・参加していなかった枠の番号 (枠の長さが slot の表) */
  on?: ReadonlyArray<number>;
  green?: ReadonlyArray<number>;
  exit?: ReadonlyArray<number>;
  /** 捕まった時刻 [秒] (増やし鬼) */
  from?: number;
  /** [始まり, 終わり, 種類] [秒] (1 秒単位の表) */
  spans?: ReadonlyArray<[from: number, to: number, kind: SpanKind]>;
  marks?: ReadonlyArray<[at: number, mark: string]>;
}

/** start と end は、録画の中の時刻 [tick]。録画と時間を合わせられなければ null */
export interface Table {
  start: number | null;
  end?: number | null;
  /** 1 枠の長さ [tick] */
  slot?: number;
  /** 鬼の移り変わり [tick, 何人目の鬼か, 名前] */
  oniLog?: ReadonlyArray<[at: number, which: number, name: string]>;
  rows: ReadonlyArray<TableRow>;
}

/** 競争の記録 [tick] */
export interface Racer {
  name: string;
  start: number;
  goal: number;
  prize: number;
}

/** 編集した動画。cuts は [始まり, 終わり, キーフレームのあるシーン] */
export interface Film {
  cues: ReadonlyArray<Cue>;
  cuts: ReadonlyArray<[from: number, to: number, scene: string]>;
}

/** 回や催しごとに決めておくこと */
export interface GameInfo {
  games: ReadonlyArray<Game>;
  note: string;
  /** 頭の印で鬼を数える回か */
  marks: boolean;
  table?: Table | undefined;
  /** 闘技場での試合 (時間は、会場のライトから arena.ts が読む) */
  arena?: boolean;
  /** 会場が地下の回 */
  underground?: boolean;
  tail?: number;
  area?: [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
  view?: NonNullable<ReplayData["view"]>;
  /** 場所だけを見せる録画。人・チャット・時間は書き出さず、/minecraft/places/<slug>/3d/ の画面で見る。start は歩き始めるところ */
  scenery?: { start: NonNullable<LabyrinthData["start"]> };
  race?: ReadonlyArray<Racer>;
  film?: Film;
}

const at = (s: string): number => {
  const [m, sec] = s.split(":").map(Number);
  return (m * 60 + sec) * 20;
};
const game = (start: string, end?: string, label?: string): Game => ({ start: at(start), end: end === undefined ? undefined : at(end), label });

/** 記事の記録画像 (または、その画像を作った hide-and-seek-timeline のデータ) から写した表 */
export const tables: Record<string, Table> = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "tables.json"), "utf8"));

/** 録画のチャット (start や終了の合図) から決めた時間。[録画の中の 分:秒] */
const times: Record<string, ReadonlyArray<Game>> = {
  7: [game("0:02", "20:01")],
  18: [game("0:00")],
  19: [game("0:04", "10:10")],
  20: [game("0:06", "15:03")],
  21: [game("0:00", "15:02")],
  22: [game("0:48", "15:56")],
  23: [game("0:12", "15:16")],
  24: [game("0:00", "15:01")],
  25: [game("0:02", "15:06")],
  26: [game("0:09", "15:12")],
  27: [game("0:00", "14:38", "隠れ鬼"), game("29:36", "50:24", "増やし鬼")],
  28: [game("0:07", "15:12")],
  29: [game("0:41", "15:52", "1 回戦"), game("25:41", "40:46", "2 回戦")],
  30: [game("0:23", "15:26")],
  31: [game("0:02", "15:02")],
  32: [game("0:03", "15:03")],
  33: [game("0:25", "15:28")],
  34: [game("0:05", "15:06")],
  35: [game("0:07", "15:05")],
  36: [game("0:09", "14:56")],
  37: [game("0:15", "15:17")],
  39: [game("0:18", "10:20")],
  40: [game("0:30", "15:36")],
  41: [game("0:00", "14:04")],
  42: [game("0:57", "16:04")],
  43: [game("0:00", "8:39")],
  44: [game("0:00", "15:02")],
  45: [game("0:03", "10:01")],
  46: [game("0:03", "10:12")],
  47: [game("20:25", "30:37")],
  48: [game("0:34", "10:38")],
};

/** 隠れ鬼ではない催しの録画。キーは場所 (src/data/minecraft-places.json) の slug で、録画は r2-upload/flashback/<slug>.zip */
export const EVENTS: Record<string, Omit<GameInfo, "marks">> = {
  "domino-map-art-2025": {
    games: [game("0:07", "15:19", "頂上をめざす競争"), game("20:38", "21:27", "ドミノ倒し")],
    /** 終わったあとに残す長さ [tick] */
    tail: at("4:00"),
    /** 残す範囲 [x0, y0, z0, x1, y1, z1]。上空の Y=320 まで積んである */
    area: [-9304, 44, -1366, -9140, 320, -1192],
    /** はじめの全体の表示 [見ている先の x, y, z, 向き, 見下ろす角度 (度), 距離] */
    view: [-9222, 184, -1279, 35, 14, 300],
    /** 頂上をめざす競争の記録 (主催者の表) [名前, スタート時刻, ゴール時刻, 賞金]。1 位から順に並べる。エリトラで飛んで着いた人は対象外 */
    race: ([
      ["MG42_", "0:27", "5:20", 2024],
      ["kasuku33", "0:38", "6:50", 1012],
      ["rokuharatandai3", "2:45", "7:13", 675],
      ["ShiroqRi", "0:39", "7:14", 506],
      ["ri_dhia", "1:00", "7:30", 405],
      ["takoyaki_ooo", "1:07", "7:47", 338],
      ["sabineko_427", "6:29", "10:43", 290],
      ["SAZZ2000", "7:30", "10:45", 253],
      ["Tsubumame1", "7:03", "12:31", 225],
    ] satisfies ReadonlyArray<[string, string, string, number]>).map(([name, start, goal, prize]) => ({ name, start: at(start), goal: at(goal), prize })),
    /** 当日の動画。カメラは video-<slug>.json (Flashback の編集画面のキーフレーム) */
    film: {
      /** 動画の時刻 [秒] at から、録画の a から b までを rate 倍速で流している。YouTube のシーク用のサムネイル (5 秒おき) と見くらべて決めた */
      cues: [
        { at: 183.88, a: 400, b: 15210, rate: 5 },
        { at: 331.9, a: 24870, b: 26690, rate: 1 },
      ],
      /**
       * カットの切り替わり [始まり, 終わり, キーフレームのあるシーン]。
       * after は動画のあとで、録画の最後まで花火を見るためにこのサイトで足したカメラ。
       * 24980・25180・25380 は、前後のサムネイルのまんなかなので、2.5 秒 (50 tick) までずれているかもしれない
       */
      cuts: [[400, 15210, "Scene 1"], [24870, 24980, "fall-fps"], [24980, 25180, "south-west"], [25180, 25380, "left-fps"], [25380, 25700, "fall-fps"], [25700, 26690, "left-fps"], [26690, 29892, "after"]],
    },
    note: "帯は、頂上 (Y=320) をめざして登り始めてから着くまでの時間で、数字は順位です。時刻と賞金は主催者の記録のとおりで、エリトラで飛んで着いた人は対象外です。録画した人から離れていて、映っていない時間もあります。モブは再現していません。",
  },
  "frederica-irving-statue": {
    games: [],
    /** 像 (高さは Y=270 まで) と、南の線路まで */
    area: [4532, 50, 2740, 4788, 276, 2996],
    view: [4660, 160, 2856, 12, 8, 225],
    /** 線路の横の足場。録画した人が最後に像を見ていたところ */
    scenery: { start: [4662.5, 103, 2953.5, 180, -30] },
    note: "",
  },
};

const notes: Record<string, string> = {
  1: "鬼の表は、記事の賞金表のとおりです (20 秒ごと)。",
  2: "鬼の表は、記事の賞金表のとおりです (30 秒ごと)。緑は、鬼でも賞金が加算された時間です。",
  3: "鬼の表は、記事の賞金表のとおりです (30 秒ごと)。灰色は参加していなかった時間です。",
  4: "増やし鬼の回です。捕まった人は、最後まで鬼になります。捕まった時刻は記事の賞金表のとおりです。",
  5: "残っている録画はゲームが終わったあとの 2 分あまりだけで、ゲーム中の動きは再生できません。鬼の表は記事の賞金表のとおりです (30 秒ごと)。",
  6: "増やし鬼の回です。最初の 3 分は録画に残っていません。捕まった時刻は記事の賞金表のとおりです。",
  38: "この回は隠れ鬼ではなく、闘技場での 3 人対 3 人の試合です。相手の陣地のまんなかの穴に飛び込むと 1 点で、自分のチームのライトが 1 つ点きます。先に 5 つ点けたチームの勝ちで、そのあとに点いたライトは得点に数えていません。両側の道は速い代わりに、落とされるとやり直しになります。まんなかの道は落とされにくい代わりに、ソウルサンドで足が遅くなります。チームは革の上着の色で分けています。得点した人は、ライトが点く直前に穴へ落ちた人を、動きから割り出しました。",
};
const TIMELINE = "鬼の表は、記事の記録画像のとおりです。オレンジはタッチされてから次の人にタッチするまで、赤は鬼の印を付けていた時間です。";
const HEAD = "鬼の時間は、録画で鬼の印のブロックを頭にかぶっていた時間です。";

export const gameInfo = (no: number | string): GameInfo => {
  if (EVENTS[no]) return { marks: false, ...EVENTS[no] };
  const t = tables[no];
  const arena = no === 38;
  const list = t ? (t.start === null ? [] : [{ start: t.start, end: t.end ?? undefined }]) : arena ? [] : times[no];
  if (!list) throw new Error(`第${no}回の時間が決まっていません`);
  return { games: list, table: t, arena, marks: !arena, underground: no === 44, note: notes[no] ?? (t ? TIMELINE : HEAD) };
};
