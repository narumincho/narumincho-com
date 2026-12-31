import { KAKURE_ONI_ID, type Entry } from "./entries.ts";

/** 「次に読む」に出す数 */
const MAX_RELATED = 3;

/** URL の始まりの部分。definy/iot と definy/history のように、同じ題材の記事はここがそろっている */
const topic = (entry: Entry): string => entry.data.slug.split("/")[0]!;

/**
 * 記事の終わりの「次に読む」に出すもの。
 * 同じタグ (少ない記事にしか付いていないタグほど強い) と、同じ題材 (URL の始まり) のものから選び、
 * 足りない分は同じ種類 (記事か Webアプリ) で日付の近いものにする。
 * 子ページは親のタグで選ぶ。上に親へのリンクがあるので、親は出さない
 */
export const relatedArticles = (article: Entry, all: ReadonlyArray<Entry>): ReadonlyArray<Entry> => {
  const parent = all.find((a) => a.id === article.data.parent);
  const tags: ReadonlySet<string> = new Set([...article.data.tags, ...(parent?.data.tags ?? [])]);
  const candidates = all.filter((a) => a.data.kind !== "subpage" && a.data.parent !== KAKURE_ONI_ID && a !== article && a !== parent);
  const tagged: ReadonlyMap<string, number> = new Map([...tags].map((tag) => [tag, candidates.filter((a) => a.data.tags.includes(tag)).length]));
  const kind = (parent ?? article).data.kind;
  const score = (a: Entry): number =>
    a.data.tags.reduce((sum, tag) => sum + (tags.has(tag) ? 1 + 1 / tagged.get(tag)! : 0), 0)
    + (topic(a) === topic(article) ? 2 : 0)
    + (a.data.kind === kind ? 0.1 : 0);
  const distance = (a: Entry): number => Math.abs(a.data.createdAt.getTime() - article.data.createdAt.getTime());
  return candidates
    .map((a) => ({ a, score: score(a), distance: distance(a) }))
    .sort((x, y) => y.score - x.score || x.distance - y.distance)
    .slice(0, MAX_RELATED)
    .map(({ a }) => a);
};
