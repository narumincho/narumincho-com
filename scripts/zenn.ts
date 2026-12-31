// Zenn に書いた記事の一覧を取得して src/data/zenn-articles.json に保存する。
// 記事の中身は移さず、トップの「活動履歴」に zenn.dev へのリンクとして並べる
// 使い方: npm run zenn
import fs from "node:fs";

const USERNAME = "narumincho";
const articles: { title: string; url: string; emoji: string; publishedAt: string }[] = [];
for (let page = 1; page; ) {
  const response = await fetch(`https://zenn.dev/api/articles?username=${USERNAME}&order=latest&page=${page}`);
  if (!response.ok) throw new Error(`Zenn API: ${response.status}`);
  const json = await response.json();
  for (const a of json.articles) {
    articles.push({
      title: a.title,
      url: `https://zenn.dev${a.path}`,
      emoji: a.emoji,
      publishedAt: a.published_at,
    });
  }
  page = json.next_page;
}
fs.writeFileSync(new URL("../src/data/zenn-articles.json", import.meta.url), `${JSON.stringify(articles, null, 2)}\n`);
console.log(`zenn: ${articles.length} articles`);
