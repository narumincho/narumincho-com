// YouTube の動画の一覧を取得して src/data/youtube-videos.json に保存する。
// トップの一覧に YouTube へのリンクとして並べる。
// フィードで取れるのは新しい 15 本だけなので、それより前の動画は今あるものを残す (消した動画は手で消す)
// 使い方: npm run youtube
import fs from "node:fs";

const CHANNEL_ID = "UCDGsMJptdPNN_dbPkTl9qjA";
/** 載せないもの */
const IGNORE: ReadonlySet<string> = new Set([
  "34pGtCbc7HE", // 始まっていないライブ配信の枠
  // Watch Dogs の RTA は、speedrun.com に載っている一番速い記録だけにする
  "zO0qJgMwLXU",
  "oszZoGuIsjg",
  "TJjq93ozbX0", // 寝ながら移動する村人 #shorts
  "zOPFMg40Kog", // 新世界樹の迷宮 フレドリカ Timelapse #shorts
  "pF_2s_fQ420", // 星型多角形 Star polygon
]);
const file = new URL("../src/data/youtube-videos.json", import.meta.url);

const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`);
if (!response.ok) throw new Error(`YouTube: ${response.status}`);
const xml = await response.text();

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" };
const pick = (entry: string, tag: string): string | undefined =>
  entry.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1]!.replace(/&(?:lt|gt|quot|amp|#39);/g, (e) => ENTITIES[e]!);

interface Video {
  id: string;
  title: string;
  short?: boolean;
  publishedAt: string;
  speedrunUrl?: string;
}

const saved: ReadonlyArray<Video> = JSON.parse(fs.readFileSync(file, "utf8"));
const videos = new Map(saved.map((v) => [v.id, v]));
for (const [entry] of xml.matchAll(/<entry>.*?<\/entry>/gs)) {
  const id = pick(entry, "yt:videoId")!;
  if (IGNORE.has(id)) continue;
  videos.set(id, {
    ...videos.get(id), // 手で足した speedrunUrl を残す
    id,
    title: pick(entry, "title")!,
    // ショートは、リンク先が /shorts/ になっている
    ...(entry.includes("youtube.com/shorts/") && { short: true }),
    publishedAt: pick(entry, "published")!,
  });
}
const list = [...videos.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
fs.writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
console.log(`youtube: ${list.length} videos`);
