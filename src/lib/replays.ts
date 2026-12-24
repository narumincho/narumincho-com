import fs from "node:fs";
import zlib from "node:zlib";
import type { CollectionEntry } from "astro:content";
import type { I18n } from "../i18n/lang.ts";
import type { ReplayData } from "../replay/data.ts";

/** 記事 (隠れ鬼の回) の番号。slug が kakure-oni/<番号> */
export const replayNumber = (entry: CollectionEntry<"articles">): number | undefined => {
  const no = Number(entry.data.slug.match(/^kakure-oni\/(\d+)$/)?.[1]);
  return no && fs.existsSync(`public/replay/${no}/data.bin`) ? no : undefined;
};

const readReplay = (no: number): ReplayData =>
  JSON.parse(zlib.gunzipSync(fs.readFileSync(`public/replay/${no}/data.bin`)).toString()) as ReplayData;

/** リプレイのページを作るのに使う、録画のデータの中身 */
export const replayInfo = (no: number): { accounts: Map<string, string>; words: string[] } => {
  const { rows, players, note, games } = readReplay(no);
  return {
    /** 回の参加者の、録画の中の名前 → アカウントの UUID */
    accounts: new Map([...rows, ...players].flatMap(({ name, uuid }) => (uuid ? [[name, uuid] as const] : []))),
    /** 画面に出す、日本語の説明とゲームの名前 */
    words: [note, ...games.flatMap(({ label }) => label ?? [])],
  };
};

/** 隠れ鬼ではなく、2 チームで得点を争う試合をした回 (闘技場) か */
export const isVersus = (no: number): boolean => no === 38;

/** 自動カメラのカット割り (scripts/auto-camera.mjs で作る) がある回か */
export const hasAutoCamera = (no: number): boolean => fs.existsSync(`public/replay/${no}/camera.bin`);

/**
 * リプレイと同じ時刻で流す、当日の動画 (YouTube)。キーは回。
 * start は、動画の先頭が録画の何秒目に当たるか
 */
export const REPLAY_VIDEOS: Readonly<Record<number, { youtube: string; start: number }>> = {
  1: { youtube: "Bk1cb-0M1ao", start: 269.95 },
};

/** 隠れ鬼の回の通し番号。題の「第N回」は、増やし鬼と別に数えていてずれる回があるので、どのページでも # で書く */
export const oniLabelOf = (no: number, { t }: I18n): string => `${t("隠れ鬼", "Hide-and-Tag", "Kaŝkaptoludo")} #${no}`;

export const replayPath = (no: number): string => `/kakure-oni/${no}/replay/`;

/** リプレイの曲と効果音を聴くページ */
export const MUSIC_PATH = "/kakure-oni/music/";
