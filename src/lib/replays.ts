import fs from "node:fs";
import type { CollectionEntry } from "astro:content";

/** 記事 (隠れ鬼の回) の番号。slug が kakure-oni/<番号> */
export const replayNumber = (entry: CollectionEntry<"articles">): number | undefined => {
  const no = Number(entry.data.slug.match(/^kakure-oni\/(\d+)$/)?.[1]);
  return no && fs.existsSync(`public/replay/${no}/data.bin`) ? no : undefined;
};

/** 記事に貼ってある Flashback の録画 (zip) のリンクと大きさ */
export const flashbackOf = (entry: CollectionEntry<"articles">): { href: string; size?: string } | undefined => {
  const m = entry.body?.match(/<a class="file-link" href="([^"]+\.zip)"[^>]*>[^<]*(?:<span>\(([^)]*)\)<\/span>)?/);
  if (!m) return undefined;
  // 大きさは 21916.9KB と 83.5 MiB の 2 通りの書き方がある
  const [, value, unit] = m[2]?.match(/^([\d.]+) ?(KB|MiB|MB)$/) ?? [];
  const mb = Number(value) / (unit === "KB" ? 1024 : 1);
  return { href: m[1]!, size: mb ? `${mb.toFixed(1)} MB` : undefined };
};

/**
 * リプレイと同じ時刻で流す、当日の動画 (YouTube)。キーは回。
 * start は、動画の先頭が録画の何秒目に当たるか
 */
export const REPLAY_VIDEOS: Readonly<Record<number, { youtube: string; start: number }>> = {
  1: { youtube: "Bk1cb-0M1ao", start: 269.95 },
};

export const replayPath = (no: number): string => `/kakure-oni/${no}/replay/`;
