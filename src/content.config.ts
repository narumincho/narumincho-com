import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";

/**
 * Notion から移植した記事・Webアプリ紹介・子ページと、移植のあとに書いたもの
 * ファイル名は Notion のページ ID (Notion に無いものは、同じ形の 16 進数 32 文字)。URL は slug で決まる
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
    /** 検索結果やシェアで出す説明文。書かなければ本文の始まりから作る (src/lib/description.ts) */
    description: z.string().optional(),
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
    /** Webアプリの URL。このサイトに置いたもの (/apps/) は / から始まるパス */
    url: z.string().optional(),
    /** 親ページの ID (子ページのみ) */
    parent: z.string().optional(),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
    /** 開催日 (隠れ鬼の各回のみ) */
    eventDate: z.coerce.date().optional(),
    /** 開催場所 (隠れ鬼の各回のみ) */
    eventPlace: z.string().optional(),
    /** Flashback の録画 (隠れ鬼の各回のみ)。各回に 1 つで、録画していない回は書かない */
    flashback: z.object({ url: z.url(), size: z.string() }).optional(),
    /** Notion から移植したもののみ */
    notionId: z.string().optional(),
  }),
});

/**
 * もりのパーティ! (マイクラのサーバー) の地上絵
 * ファイル名の番号が URL /map-art/<番号>/ になる
 */
const chijoe = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/chijoe" }),
  schema: z.object({
    no: z.number(),
    title: z.string(),
    /** 所有しており展示中 / 所有しており未展示 / 未所持。floor は展示中のものだけに付ける */
    status: z.string(),
    /** 地上絵博物館のフロア */
    floor: z.string().optional(),
    /** 購入価格 [どんぐり] */
    price: z.number().optional(),
    /** 購入場所の地名 */
    place: z.string().optional(),
    /** 購入場所の座標 */
    coordinates: z.string().optional(),
    /** 今も建っている地上絵の中心。サーバーの地図の画像で、2026-12-31 に確かめたもの。離れて建っているものは、それぞれ書く */
    builtAt: z.array(z.object({ x: z.number(), z: z.number(), end: z.boolean().default(false) })).default([]),
    /** 博物館の本の、ゲームの中でまだ直していない間違い。本文には直したあとの文を書く。page が無いものは、地図のアイテム名。ゲームの中で直したら消す */
    bookFixes: z.array(z.object({ page: z.number().optional(), from: z.string(), to: z.string() })).default([]),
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
 * 記事と地上絵の英語・エスペラント語訳。題と説明文と本文だけを持ち、ほかの情報は元の記事から取る。
 * ID は <言語>/<articles か chijoe>/<元のファイル名>。読み方は src/lib/translations.ts
 */
const translations = defineCollection({
  loader: glob({
    pattern: "{en,eo}/{articles,chijoe}/*.md",
    base: "./src/content/translations",
    generateId: ({ entry }) => entry.replace(/\.md$/, ""),
  }),
  schema: z.object({
    title: z.string(),
    /** 元の記事に description があるものだけ */
    description: z.string().optional(),
  }),
});

/**
 * Minecraft のユーザー。ID は Minecraft の UUID で、URL /minecraft/users/<UUID>/ になる
 */
const minecraftUsers = defineCollection({
  loader: file("src/data/minecraft-users.json", {
    parser: (text) => {
      const users: ReadonlyArray<{ uuid: string }> = JSON.parse(text);
      return users.map((user) => ({ id: user.uuid, ...user }));
    },
  }),
  schema: z.object({
    uuid: z.uuid(),
    name: z.string(),
    /** Notion にページがあった人のみ */
    notionId: z.string().optional(),
    /** 旧名などのメモ */
    note: z.array(z.string()).default([]),
    /** 前に使っていた別のアカウント。記録は今のアカウントにまとめる。前のものではなく、今のアカウントと使い分けているものは alt */
    formerAccounts: z.array(z.object({ uuid: z.uuid(), name: z.string(), notionId: z.string().optional(), alt: z.literal(true).optional() })).default([]),
    /** 参加した隠れ鬼の回 (記事の ID)。前のアカウントで参加した回も含む */
    kakureOni: z.array(z.string()).default([]),
  }),
});

/** Zenn に書いた記事 (npm run zenn で更新)。中身は移さず zenn.dev へのリンクとして並べる */
const zennArticles = defineCollection({
  loader: file("src/data/zenn-articles.json", {
    parser: (text) => {
      const articles: ReadonlyArray<{ url: string }> = JSON.parse(text);
      return articles.map((article) => ({ id: article.url, ...article }));
    },
  }),
  schema: z.object({
    title: z.string(),
    url: z.url(),
    emoji: z.string(),
    publishedAt: z.coerce.date(),
  }),
});

/** YouTube の動画 (npm run youtube で更新)。YouTube へのリンクとして並べる */
const youtubeVideos = defineCollection({
  loader: file("src/data/youtube-videos.json"),
  schema: z.object({
    title: z.string(),
    /** ショート動画 */
    short: z.boolean().default(false),
    /** RTA の動画なら、speedrun.com の記録のページ */
    speedrunUrl: z.url().optional(),
    publishedAt: z.coerce.date(),
  }),
});

/**
 * マイクラの場所 (隠れ鬼の会場、地上絵の購入場所など)。
 * 記事の eventPlace や地上絵の place は、この name で指す
 */
const minecraftPlaces = defineCollection({
  loader: file("src/data/minecraft-places.json", {
    parser: (text) => {
      const places: ReadonlyArray<{ slug: string }> = JSON.parse(text);
      return places.map((place) => ({ id: place.slug, ...place }));
    },
  }),
  schema: z.object({
    /** URL に使う名前 (/minecraft/places/<slug>/) */
    slug: z.string().regex(/^[a-z0-9-]+$/),
    name: z.string(),
    /** この場所を含む、より大きな場所の slug */
    parent: z.string().optional(),
    /** この場所について書いた記事の slug */
    article: z.string().optional(),
    /** この場所を映した YouTube の動画の ID (src/data/youtube-videos.json にあるもの) */
    videos: z.array(z.string()).default([]),
    /** この場所そのものを描いた地上絵の番号 (ここで買った地上絵は、地上絵の place から出す) */
    mapArts: z.array(z.int()).default([]),
    /** 持ち主・建てた人の Minecraft の UUID */
    owners: z.array(z.uuid()).default([]),
    /** サーバーの地図で開く地点。隠れ鬼の会場は、録画で参加者がいたあたりの真ん中 */
    locations: z
      .array(
        z.object({
          /** 地点が 2 つ以上あるときの名前 */
          label: z.string().optional(),
          dimension: z.enum(["minecraft_overworld", "minecraft_the_nether", "minecraft_the_end"]).optional(),
          x: z.int(),
          y: z.int(),
          z: z.int(),
          zoom: z.int().min(0).max(5),
        }),
      )
      .default([]),
  }),
});

/**
 * 巨大迷宮への挑戦 (Notion の「巨大迷宮 挑戦者」DB)。
 * プレイヤー・クリア日・クリアしたか・ダイヤモンドブロックを渡したか・スクリーンショットだけを移植している
 */
const giantLabyrinthChallenges = defineCollection({
  loader: file("src/data/giant-labyrinth-challenges.json", {
    parser: (text) => {
      const challenges: ReadonlyArray<{ notionId: string }> = JSON.parse(text);
      return challenges.map((challenge, i) => ({ id: String(i + 1), ...challenge }));
    },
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

export const collections = { articles, chijoe, translations, minecraftUsers, minecraftPlaces, giantLabyrinthChallenges, zennArticles, youtubeVideos };
