// いいねできる記事のページ ID の一覧。Worker の /api/likes/<id> が、知らない ID を受け付けないために使う
import { getCollection } from "astro:content";

export async function GET() {
  const ids = (await getCollection("articles")).map((article) => article.id);
  return new Response(JSON.stringify(ids), { headers: { "content-type": "application/json" } });
}
