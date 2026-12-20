import type { CollectionEntry } from "astro:content";

export type Entry = CollectionEntry<"articles">;

/** 隠れ鬼 開催歴のページ ID */
export const KAKURE_ONI_ID = "1aa33257b9cf809db362ff9a57c7676e";

/** 隠れ鬼の一覧ページ */
export const KAKURE_ONI_PATH = "/kakure-oni/";

/** 記事のページの URL (隠れ鬼 開催歴だけは専用の一覧ページ) */
export const entryPath = (id: string): string =>
  id === KAKURE_ONI_ID ? KAKURE_ONI_PATH : `/articles/${id}/`;

/** カバー画像か、本文の最初の画像 */
export const thumbnailOf = (entry: Entry): string | undefined =>
  entry.data.cover ?? entry.body?.match(/<img src="(\/notion\/[^"]+)"/)?.[1];

/** 新しいものが先 */
export const newestFirst = (a: Entry, b: Entry): number =>
  (b.data.eventDate ?? b.data.createdAt).getTime() -
  (a.data.eventDate ?? a.data.createdAt).getTime();

const yearFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  timeZone: "Asia/Tokyo",
});

export const yearOf = (date: Date): number =>
  Number(yearFormat.formatToParts(date).find((p) => p.type === "year")?.value);
