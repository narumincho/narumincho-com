// 記事の外部リンクを調べて、リンク切れのものを src/data/dead-links.json に保存する。
// ここに入ったリンクには、サイトで「リンク切れ」と表示する。
// 自動のアクセスを断るサイト (403 など) や一時的なエラーは、リンク切れに数えない
// 使い方: npm run dead-links
import fs from "node:fs";
import path from "node:path";
import { DEAD_LINKS_PATH } from "../src/lib/dead-links.mjs";

const TIMEOUT = 8_000;
const CONCURRENCY = 24;

/** @type {Set<string>} */
const urls = new Set();
for (const dir of ["src/content/articles", "src/content/chijoe"]) {
  for (const name of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, name), "utf8");
    for (const [, html, markdown, app] of text.matchAll(/<a [^>]*?href="(https?:[^"]+)"|\]\((https?:[^)\s]+)\)|^url: "(https?:[^"]+)"/gm)) {
      urls.add((html ?? markdown ?? app).replace(/&amp;/g, "&"));
    }
  }
}

const isDead = async (/** @type {string} */ url) => {
  // X は消された投稿のページも 200 で返すので、埋め込み用の API で調べる
  const target = /^https:\/\/(?:x|twitter)\.com\/\w+\/status\/\d+/.test(url)
    ? `https://publish.x.com/oembed?omit_script=1&url=${encodeURIComponent(url)}`
    : url;
  try {
    const response = await fetch(target, {
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { "user-agent": "Mozilla/5.0 (compatible; link-check)" },
    });
    await response.body?.cancel();
    return response.status === 404 || response.status === 410;
  } catch (error) {
    // ドメインが無くなっている
    return error instanceof Error && /** @type {{ code?: string } | undefined} */ (error.cause)?.code === "ENOTFOUND";
  }
};

const findDead = async (/** @type {Iterable<string>} */ targets) => {
  const queue = [...targets];
  /** @type {string[]} */
  const dead = [];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) if (await isDead(url)) dead.push(url);
    }),
  );
  return dead.sort();
};

// たまたま失敗したものを入れないように、リンク切れに見えたものはもう一度調べる
const dead = await findDead(await findDead(urls));
if (urls.size > 0 && dead.length > urls.size / 2) throw new Error("半分以上がリンク切れです。ネットワークにつながっていないようです");

const json = `${JSON.stringify(dead, null, 2)}\n`;
if (!fs.existsSync(DEAD_LINKS_PATH) || fs.readFileSync(DEAD_LINKS_PATH, "utf8") !== json) {
  fs.writeFileSync(DEAD_LINKS_PATH, json);
  // 記事の Markdown の変換結果は Astro がキャッシュしているので、変わったら変換し直させる
  for (const cache of [".astro/data-store.json", "node_modules/.astro/data-store.json"]) fs.rmSync(cache, { force: true });
}
console.log(`dead-links: ${urls.size} links, ${dead.length} dead\n${dead.map((url) => `  ${url}`).join("\n")}`);
