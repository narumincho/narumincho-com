// 活動履歴: 記事と Webアプリと Zenn の記事と YouTube の動画と OSS へのコントリビュートを同じ一覧に並べる。
// トップページと RSS (src/pages/[...lang]/rss.xml.ts) で使う
import { getCollection } from "astro:content";
import { siteData } from "../data/siteData.ts";
import type { I18n } from "../i18n/lang.ts";
import { nameIn } from "../i18n/names.ts";
import { articleDescription } from "./description.ts";
import { entryPath, isInSite, thumbnailOf, youtubeThumbnail, youtubeUrl } from "./entries.ts";
import { getArticles } from "./translations.ts";

export type ActivityKind = "article" | "webapp" | "zenn" | "youtube" | "oss";

export interface Activity {
  kind: ActivityKind;
  /** いいねの数を出す記事のページ ID (ほかのサイトを開くものには無い) */
  likeId?: string;
  title: string;
  /** 説明文 (ほかのサイトを開くものには無い) */
  description?: string;
  /** このサイトのページは、言語を付けたパス。ほかのサイトは URL */
  href: string;
  date: Date;
  thumb?: string;
  icon: string;
  /** 日本語のままのタグの名前 */
  tags: ReadonlyArray<string>;
  /** 題名とは別に置くリンク (Webアプリを開く、RTA の記録を見る、リリースのブログを読む) */
  link?: { href: string; label: string };
}

/** 新しい順 */
export const getActivities = async (locale: I18n): Promise<ReadonlyArray<Activity>> => {
  const { lang, t, path } = locale;
  const entries = (await getArticles(lang)).flatMap((e): ReadonlyArray<Activity> => e.data.kind === "subpage" ? [] : [{
    kind: e.data.kind,
    likeId: e.id,
    title: e.data.title,
    description: articleDescription(e, locale),
    href: path(entryPath(e)),
    date: e.data.createdAt,
    thumb: thumbnailOf(e),
    icon: e.data.icon ?? "📝",
    tags: e.data.tags,
    link: e.data.url ? { href: isInSite(e.data.url) ? path(e.data.url) : e.data.url, label: t("アプリを開く", "Open the app", "Malfermi la aplikaĵon") } : undefined,
  }]);
  const zenn = (await getCollection("zennArticles")).map((z): Activity => ({
    kind: "zenn",
    title: nameIn(lang, z.data.title),
    href: z.data.url,
    date: z.data.publishedAt,
    icon: z.data.emoji,
    tags: [],
  }));
  const youtube = (await getCollection("youtubeVideos")).map((v): Activity => ({
    kind: "youtube",
    title: nameIn(lang, v.data.title),
    href: youtubeUrl(v),
    date: v.data.publishedAt,
    thumb: youtubeThumbnail(v.id),
    icon: "🎬",
    tags: [],
    link: v.data.speedrunUrl ? { href: v.data.speedrunUrl, label: t("speedrun.com の記録", "Record on speedrun.com", "Rekordo ĉe speedrun.com") } : undefined,
  }));
  const oss = siteData.contributions.map((c): Activity => ({
    kind: "oss",
    title: c.title[lang],
    href: c.url,
    date: new Date(c.mergedAt),
    icon: c.icon,
    tags: [],
    link: c.release && { href: c.release.href, label: c.release.label[lang] },
  }));
  return [...entries, ...zenn, ...youtube, ...oss].sort((a, b) => b.date.getTime() - a.date.getTime());
};
