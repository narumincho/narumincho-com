import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

/**
 * Notion から移植した記事・Webアプリ紹介・子ページ
 * ファイル名 (Notion のページ ID) が URL /articles/<id>/ になる
 */
const articles = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/articles" }),
  schema: z.object({
    title: z.string(),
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
    notionId: z.string(),
  }),
});

export const collections = { articles };
