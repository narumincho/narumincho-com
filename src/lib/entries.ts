import type { CollectionEntry } from "astro:content";

// ページのパスは、どれも日本語のページのもの。ほかの言語のページからは i18n() の path() に通して使う
export { minecraftAvatar, minecraftBody } from "./minecraft-skins.ts";

export type Entry = CollectionEntry<"articles">;

export type MinecraftUser = CollectionEntry<"minecraftUsers">;

export type Chijoe = CollectionEntry<"chijoe">;

/** 隠れ鬼 開催歴のページ ID */
export const KAKURE_ONI_ID = "1aa33257b9cf809db362ff9a57c7676e";

export type YoutubeVideo = CollectionEntry<"youtubeVideos">;

/** YouTube の動画のページの URL */
export const youtubeUrl = (video: YoutubeVideo): string =>
  video.data.short ? `https://www.youtube.com/shorts/${video.id}` : `https://www.youtube.com/watch?v=${video.id}`;

/** YouTube の動画のサムネイル。どの動画にもある、黒い帯の付かない大きさ (320×180) */
export const youtubeThumbnail = (id: string): string => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

export type MinecraftPlace = CollectionEntry<"minecraftPlaces">;

export const minecraftPlacePath = (slug: string): string => `/minecraft/places/${slug}/`;

/** 場所の名前 (記事の eventPlace、地上絵の place) から場所を引く。DB にない名前はビルドを止める */
export const placeByName = (places: ReadonlyArray<MinecraftPlace>, name: string): MinecraftPlace => {
  const place = places.find((p) => p.data.name === name);
  if (!place) throw new Error(`src/data/minecraft-places.json に「${name}」がありません`);
  return place;
};

/** この場所を映した動画。youtube-videos.json にない ID はビルドを止める */
export const videosOf = (place: MinecraftPlace, videos: ReadonlyArray<YoutubeVideo>): ReadonlyArray<YoutubeVideo> =>
  place.data.videos.map((id) => {
    const video = videos.find((v) => v.id === id);
    if (!video) throw new Error(`src/data/youtube-videos.json に ${id} がありません`);
    return video;
  });

/** 巨大迷宮 のページ ID */
export const GIANT_LABYRINTH_ID = "426bcc108ec94e95a8d9733b3190ad47";

/** 巨大迷宮 のページの URL */
export const GIANT_LABYRINTH_PATH = "/giant-labyrinth/";

/** 巨大迷宮のページと、その下のページ */
export const LABYRINTH_PATHS = {
  about: GIANT_LABYRINTH_PATH,
  "3d": `${GIANT_LABYRINTH_PATH}3d/`,
  hints: `${GIANT_LABYRINTH_PATH}hints/`,
  building: `${GIANT_LABYRINTH_PATH}building/`,
  challengers: `${GIANT_LABYRINTH_PATH}challengers/`,
} as const;

/** 巨大迷宮への挑戦 1 件の、挑戦者のページの中での位置 */
export const giantLabyrinthChallengePath = (id: string): string => `${LABYRINTH_PATHS.challengers}#challenge-${id}`;

/** もりのパーティ! 地上絵 のページ ID */
export const CHIJOE_ID = "13433257b9cf80449116fd2f70664468";

/** 隠れ鬼の一覧ページ */
export const KAKURE_ONI_PATH = "/kakure-oni/";

/** 専用のページ (src/pages/) で表示する記事 */
export const CUSTOM_PAGE_IDS: ReadonlySet<string> = new Set([KAKURE_ONI_ID, CHIJOE_ID, GIANT_LABYRINTH_ID]);

/** このサイトの中のもの (Webアプリの public/apps/ など) へのリンクか。ほかのサイトは新しいタブで開く */
export const isInSite = (href: string): boolean => href.startsWith("/");

/** 記事のページの URL */
export const entryPath = (entry: Entry): string => `/${entry.data.slug}/`;

/** トップの活動履歴を、そのタグで絞り込んで開く URL。タグの名前は、どの言語でも日本語のまま使う */
export const tagPath = (tag: string): string => `/?tag=${encodeURIComponent(tag)}#articles`;

/** Minecraft のユーザーのページの URL */
export const minecraftUserPath = (uuid: string): string => `/minecraft/users/${uuid}/`;

/** 地上絵のページの URL */
export const chijoePath = (no: number): string => `/map-art/${no}/`;

/** 隠れ鬼の回の参加者 (Minecraft ユーザー DB の「隠れ鬼 参加」から) */
export const participantsOf = (event: Entry, users: ReadonlyArray<MinecraftUser>): ReadonlyArray<MinecraftUser> =>
  users.filter((user) => user.data.kakureOni.includes(event.id));

/** カバー画像か、本文の最初の画像。どちらもなければ、本文の最初の動画の poster (再生する前に出す画像) */
export const thumbnailOf = (entry: Entry): string | undefined =>
  entry.data.cover ??
  entry.body?.match(/<img src="(\/notion\/[^"]+)"/)?.[1] ??
  entry.body?.match(/<video [^>]*poster="(\/notion\/[^"]+)"/)?.[1];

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
