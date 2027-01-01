// 記事と地上絵を、ページの言語で読む。訳は src/content/translations/<言語>/ にある
import { getCollection, getEntry, render } from "astro:content";
import type { Lang } from "../i18n/lang.ts";
import type { Chijoe, Entry } from "./entries.ts";

const titles = async (lang: Lang) => new Map(
  (await getCollection("translations", ({ id }) => id.startsWith(`${lang}/`))).map((translation) => [translation.id, translation]),
);

/** 題・説明文・本文を訳に置き換える。訳がまだ無いものは日本語のまま */
export const getArticles = async (lang: Lang): Promise<ReadonlyArray<Entry>> => {
  const articles = await getCollection("articles");
  if (lang === "ja") return articles;
  const translations = await titles(lang);
  return articles.map((article) => {
    const translation = translations.get(`${lang}/articles/${article.id}`);
    return translation ? { ...article, body: translation.body, data: { ...article.data, ...translation.data } } : article;
  });
};

/** 題を訳に置き換える。訳がまだ無いものは日本語のまま */
export const getChijoe = async (lang: Lang): Promise<ReadonlyArray<Chijoe>> => {
  const works = await getCollection("chijoe");
  if (lang === "ja") return works;
  const translations = await titles(lang);
  return works.map((work) => {
    const translation = translations.get(`${lang}/chijoe/${work.id}`);
    return translation ? { ...work, body: translation.body, data: { ...work.data, ...translation.data } } : work;
  });
};

/** 本文を組み立てる。訳がまだ無ければ日本語の本文を使い、untranslated で知らせる */
export const renderIn = async (lang: Lang, entry: Entry | Chijoe) => {
  const translation = lang === "ja" ? undefined : await getEntry("translations", `${lang}/${entry.collection}/${entry.id}`);
  const { Content } = await render(translation ?? entry);
  return { Content, untranslated: lang !== "ja" && !translation };
};
