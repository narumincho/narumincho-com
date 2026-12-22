import fs from "node:fs";
import type { CollectionEntry } from "astro:content";

/** 記事 (隠れ鬼の回) の番号。slug が kakure-oni/<番号> */
export const replayNumber = (entry: CollectionEntry<"articles">): number | undefined => {
  const no = Number(entry.data.slug.match(/^kakure-oni\/(\d+)$/)?.[1]);
  return no && fs.existsSync(`public/replay/${no}/data.bin`) ? no : undefined;
};

/**
 * リプレイと同じ時刻で流す、当日の動画 (YouTube)。キーは回。
 * start は、動画の先頭が録画の何秒目に当たるか
 */
export const REPLAY_VIDEOS: Readonly<Record<number, { youtube: string; start: number }>> = {
  1: { youtube: "Bk1cb-0M1ao", start: 269.95 },
};

export const replayPath = (no: number): string => `/kakure-oni/${no}/replay/`;
