// Notion のページ ID → 今のページの URL。worker/index.ts が古い URL の転送に使う
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { chijoePath, entryPath, giantLabyrinthChallengePath, minecraftUserPath } from "../lib/entries.ts";

/** Notion で公開していたトップページ */
const NOTION_TOP_ID = "22961d0ee2924074a22ce37f405b941a";

export const GET: APIRoute = async () => {
  const map: Record<string, string> = { [NOTION_TOP_ID]: "/" };
  for (const article of await getCollection("articles")) {
    if (article.data.notionId) map[article.data.notionId] = entryPath(article);
  }
  for (const work of await getCollection("chijoe")) map[work.data.notionId] = chijoePath(work.data.no);
  for (const { data } of await getCollection("minecraftUsers")) {
    const path = minecraftUserPath(data.uuid);
    if (data.notionId) map[data.notionId] = path;
    for (const former of data.formerAccounts) {
      if (former.notionId) map[former.notionId] = path;
      // 前のアカウントのページ (/minecraft/users/<UUID>/) も、今のアカウントのページへ
      map[former.uuid.replaceAll("-", "")] = path;
    }
  }
  for (const challenge of await getCollection("giantLabyrinthChallenges")) map[challenge.data.notionId] = giantLabyrinthChallengePath(challenge.id);
  return new Response(JSON.stringify(map), { headers: { "content-type": "application/json" } });
};
