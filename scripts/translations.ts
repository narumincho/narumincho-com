// 英語とエスペラント語の訳に、足りないものや、元の記事と形が合わないものがないかを調べる。
// 記事を書いたり直したりしたあとに実行する。直すところがあれば終了コードを 1 にする
// 使い方: npm run translations
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import zlib from "node:zlib";
import { sightseeingRoutes } from "../src/data/sightseeing-routes.ts";
import type { ReplayData } from "../src/replay/data.ts";

const LANGS: ReadonlyArray<string> = ["en", "eo"];
const JAPANESE = /[\u3040-\u30ff\u4e00-\u9fff]/;
/** 訳しても数が変わらない、HTML と Markdown の部品 */
const PARTS = {
  見出し: /^#{1,6} /gm,
  コード: /^```/gm,
  画像: /<img /g,
  リンク: /<a /g,
  表の行: /<tr>/g,
  埋め込み: /<(?:iframe|video|audio) /g,
};

const problems: string[] = [];
/** 形は合っているが、見直したほうがよいもの */
const notices: string[] = [];
const readJson = (file: string): any => JSON.parse(fs.readFileSync(file, "utf8"));
const split = (file: string) => {
  const parts = fs.readFileSync(file, "utf8").match(/^---\n(.*?)\n---\n(.*)$/s);
  if (!parts) throw new Error(`${file} に frontmatter がありません`);
  const [, frontmatter, body] = parts;
  const field = (name: string): string | undefined => {
    const value = frontmatter.match(new RegExp(`^${name}: (.*)$`, "m"))?.[1];
    return value?.startsWith('"') ? JSON.parse(value) : value;
  };
  return { field, body };
};
const names = readJson("src/i18n/names.json");
const checkName = (name: string | null | undefined, where: string) => {
  if (name && JAPANESE.test(name) && !names[name.normalize()]) problems.push(`src/i18n/names.json に「${name}」の訳がありません (${where})`);
};

/** ファイル → 最後に変えたコミットの時刻 */
const committedAt = new Map<string, number>();
let time = 0;
for (const line of execFileSync("git", ["log", "--format=@%ct", "--name-only", "--", "src/content"], { encoding: "utf8", maxBuffer: 2 ** 28 }).split("\n")) {
  if (line.startsWith("@")) time = Number(line.slice(1));
  else if (line && !committedAt.has(line)) committedAt.set(line, time);
}

let count = 0;
for (const kind of ["articles", "chijoe"]) {
  const files = fs.readdirSync(`src/content/${kind}`).filter((file) => file.endsWith(".md"));
  for (const file of files) {
    const path = `src/content/${kind}/${file}`;
    const original = split(path);
    for (const name of ["status", "floor", "place", "eventPlace"]) checkName(original.field(name), path);
    for (const tag of JSON.parse(original.field("tags") ?? "[]")) checkName(tag, path);
    for (const lang of LANGS) {
      const target = `src/content/translations/${lang}/${kind}/${file}`;
      if (!fs.existsSync(target)) {
        problems.push(`${target} がありません (${original.field("title")})`);
        continue;
      }
      count++;
      const translation = split(target);
      if (!translation.field("title")) problems.push(`${target}: title がありません`);
      if (!original.field("description") !== !translation.field("description")) problems.push(`${target}: description があるかどうかが、元の記事と違います`);
      for (const [name, pattern] of Object.entries(PARTS)) {
        const [a, b] = [original.body, translation.body].map((body) => body.match(pattern)?.length ?? 0);
        if (a !== b) problems.push(`${target}: ${name}の数が、元の記事 (${a}) と違います (${b})`);
      }
      const wrong = [...translation.body.matchAll(/ href="(\/[^"]*)"/g)]
        .map(([, href]) => href!)
        .filter((href) => !href.startsWith(`/${lang}/`) && !/^\/(?:notion|assets|archive|replay)\//.test(href));
      if (wrong.length > 0) problems.push(`${target}: ほかの言語のページへのリンクがあります: ${wrong.join(", ")}`);
      if ((committedAt.get(path) ?? 0) > (committedAt.get(target) ?? Infinity)) notices.push(`${target}: 訳したあとに、元の記事が変わっています`);
    }
  }
  for (const lang of LANGS) {
    for (const file of fs.readdirSync(`src/content/translations/${lang}/${kind}`)) {
      if (!files.includes(file)) problems.push(`src/content/translations/${lang}/${kind}/${file}: 元の記事がありません`);
    }
  }
}

for (const place of readJson("src/data/minecraft-places.json")) {
  checkName(place.name, "minecraft-places.json");
  for (const { label } of place.locations ?? []) checkName(label, "minecraft-places.json");
}
for (const { stops } of sightseeingRoutes) for (const stop of stops) if ("name" in stop) checkName(stop.name, "sightseeing-routes.ts");
for (const user of readJson("src/data/minecraft-users.json")) for (const note of user.note ?? []) checkName(note, "minecraft-users.json");
for (const file of ["youtube-videos.json", "zenn-articles.json"]) for (const { title } of readJson(`src/data/${file}`)) checkName(title, file);
const oni = readJson("src/data/kakure-oni-games.json");
for (const { label } of oni.games) checkName(label, "kakure-oni-games.json");
for (const { reason } of oni.skipped) checkName(reason, "kakure-oni-games.json");

// 3D リプレイの、説明とゲームの名前と、画面に名前が出るアイテム
const items = fs.readFileSync("src/replay/items.ts", "utf8").split("const ESPERANTO")[1]!;
for (const no of fs.readdirSync("public/replay").filter((name) => fs.existsSync(`public/replay/${name}/data.bin`))) {
  const data: ReplayData = JSON.parse(zlib.gunzipSync(fs.readFileSync(`public/replay/${no}/data.bin`)).toString());
  checkName(data.note, `リプレイ #${no}`);
  for (const { label } of data.games) checkName(label, `リプレイ #${no}`);
  const shown: ReadonlySet<number> = new Set([...data.players.flatMap((player) => (player.head ?? []).map(([, item]) => item)), ...data.drops.map(({ i }) => i)]);
  for (const item of shown) {
    const id = data.items[item]?.id;
    if (id && !items.includes(`  ${id}: `)) problems.push(`src/replay/items.ts に ${id} (${data.items[item]!.n}) のエスペラント語がありません (リプレイ #${no})`);
  }
}

for (const notice of notices) console.log(`確認: ${notice}`);
for (const problem of new Set(problems)) console.error(`要修正: ${problem}`);
console.log(`translations: 訳 ${count} 件、名前 ${Object.keys(names).length} 件、要修正 ${new Set(problems).size} 件`);
if (problems.length > 0) process.exitCode = 1;
