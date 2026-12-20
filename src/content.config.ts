import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";

/**
 * Notion から移植した記事・Webアプリ紹介・子ページ
 * ファイル名は Notion のページ ID。URL は slug で決まる
 */
const articles = defineCollection({
  // frontmatter の slug を ID に使わせず、ファイル名 (Notion のページ ID) を ID にする
  loader: glob({
    pattern: "*.md",
    base: "./src/content/articles",
    generateId: ({ entry }) => entry.replace(/\.md$/, ""),
  }),
  schema: z.object({
    title: z.string(),
    /** URL のパス (前後の / なし)。例: "will", "kakure-oni/12" */
    slug: z.string().regex(/^[a-z0-9_-]+(\/[a-z0-9_-]+)*$/),
    /** article: 記事, webapp: Webアプリ紹介, subpage: 記事の子ページ */
    kind: z.enum(["article", "webapp", "subpage"]),
    /** 一覧での並び順 (Notion のデータベースの並び順) */
    order: z.number(),
    icon: z.string().optional(),
    iconImage: z.string().optional(),
    cover: z.string().optional(),
    tags: z.array(z.string()).default([]),
    /** Webアプリの URL */
    url: z.string().optional(),
    /** 親ページの ID (子ページのみ) */
    parent: z.string().optional(),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
    /** 開催日 (隠れ鬼の各回のみ) */
    eventDate: z.coerce.date().optional(),
    /** 開催場所 (隠れ鬼の各回のみ) */
    eventPlace: z.string().optional(),
    notionId: z.string(),
  }),
});

/**
 * もりのパーティー (マイクラのサーバー) の地上絵
 * ファイル名の番号が URL /chijoe/<番号>/ になる
 */
const chijoe = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/chijoe" }),
  schema: z.object({
    no: z.number(),
    title: z.string(),
    /** 所有しており展示中 / 未所持 */
    status: z.string(),
    /** 地上絵博物館のフロア */
    floor: z.string().optional(),
    /** 購入価格 [どんぐり] */
    price: z.number().optional(),
    /** 購入場所の地名 */
    place: z.string().optional(),
    /** 購入場所の座標 */
    coordinates: z.string().optional(),
    /** 構成する地図の数 */
    maps: z.number().optional(),
    /** 作成者・販売者の Minecraft の UUID */
    creators: z.array(z.string()).default([]),
    image: z.string().optional(),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
    notionId: z.string(),
  }),
});

/**
 * Minecraft のユーザー。ID は Minecraft の UUID で、URL /minecraft/users/<UUID>/ になる
 */
const minecraftUsers = defineCollection({
  loader: file("src/data/minecraft-users.json", {
    parser: (text) =>
      (JSON.parse(text) as { uuid: string }[]).map((user) => ({ id: user.uuid, ...user })),
  }),
  schema: z.object({
    uuid: z.uuid(),
    name: z.string(),
    notionId: z.string(),
    /** 旧名などのメモ */
    note: z.array(z.string()).default([]),
    /** 参加した隠れ鬼の回 (記事の ID) */
    kakureOni: z.array(z.string()).default([]),
  }),
});

/**
 * 巨大迷宮への挑戦 (Notion の「巨大迷宮 挑戦者」DB)。
 * プレイヤー・クリア日・クリアしたか・ダイヤモンドブロックを渡したか・スクリーンショットだけを移植している
 */
const giantMazeChallenges = defineCollection({
  loader: file("src/data/giant-maze-challenges.json", {
    parser: (text) =>
      (JSON.parse(text) as { notionId: string }[]).map((challenge, i) => ({ id: String(i + 1), ...challenge })),
  }),
  schema: z.object({
    notionId: z.string(),
    /** 挑戦したプレイヤーの Minecraft の UUID */
    players: z.array(z.string()),
    cleared: z.boolean(),
    /** 報酬のダイヤモンドブロックを渡したか */
    diamondBlock: z.boolean(),
    clearedAt: z.coerce.date().optional(),
    createdAt: z.coerce.date(),
    images: z.array(z.string()),
  }),
});

export const collections = { articles, chijoe, minecraftUsers, giantMazeChallenges };
