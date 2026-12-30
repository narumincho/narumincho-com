// 隠れ鬼と、催し (ドミノ倒しなど。scripts/replay/games.mjs の EVENTS) の録画 (r2-upload/flashback/ と R2 にあり、git には入れない) が、一覧 (src/data/recordings.json) と同じかを確かめる
//   npm run recordings               手元の録画を一覧と比べる
//   npm run recordings r2            R2 の録画を、R2 が持つハッシュ値で一覧と比べる (ダウンロードしない)
//   npm run recordings download      R2 の録画をダウンロードして一覧と比べる (全部で 1.4 GB ほど。保存はしない)
//   npm run recordings save          手元に無い録画を、R2 からダウンロードして保存する (手元にあるものは上書きしない)
//   npm run recordings update        手元の録画のうち、一覧に無いものを足す。中身が変わったものは直さずに知らせる
//   npm run recordings update 48     第48回を、手元の録画に合わせて直す
// どれも、終わりに回か催しの slug (domino-map-art-2025) を書くと、それだけになる。R2 は読むだけで、書き換えない
import fs from "node:fs";
import path from "node:path";
import { checkDownload, checkFile, checkRemote, keyOf, LOCAL_DIR, measureFile, numberOf, readList, readUrls, RECORDINGS_PATH, saveRemote, writeList } from "../src/lib/recordings.mjs";
import { EVENTS } from "./replay/games.mjs";

const args = process.argv.slice(2);
const slugs = Object.keys(EVENTS);
/** 回か催しの slug。どちらでもなければ undefined @returns {number | string | undefined} */
const parseId = (/** @type {string} */ arg) => (slugs.includes(arg) ? arg : /^\d+$/.test(arg) && Number(arg) > 0 ? Number(arg) : undefined);
const command = args[0] === undefined || parseId(args[0]) !== undefined ? "local" : args.shift();
const chosen = args.flatMap((arg) => parseId(arg) ?? []);
if (!command || !["local", "r2", "download", "save", "update"].includes(command) || chosen.length !== args.length) {
  console.error(`使い方: npm run recordings [r2 | download | save | update] [回か催し...]\n催し: ${slugs.join("、")}`);
  process.exit(1);
}

const LIST_NAME = path.relative(process.cwd(), RECORDINGS_PATH);
const FOLDER = path.join(LOCAL_DIR, "flashback");
const list = readList();
/** @type {Map<number | string, string>} */
const urls = new Map(readUrls());
// 催しの録画は記事に URL が無いので、隠れ鬼の録画と同じバケットの URL にする
const [someUrl] = urls.values();
if (someUrl) for (const slug of slugs) urls.set(slug, new URL(`/${keyOf(slug)}`, someUrl).href);
/** R2 でのパスから、回か催しの slug を取り出す */
const idOf = (/** @type {string} */ key) => numberOf(key) ?? slugs.find((slug) => keyOf(slug) === key);
const nameOf = (/** @type {number | string} */ id) => (typeof id === "number" ? `第${id}回` : id);
const localFile = (/** @type {number | string} */ id) => path.join(LOCAL_DIR, keyOf(id));
const local = fs.existsSync(FOLDER) ? fs.readdirSync(FOLDER).flatMap((name) => idOf(`flashback/${name}`) ?? []) : [];
/** 回の順に並べ、催しはそのあとにする */
const sorted = (/** @type {Iterable<number | string>} */ ids) =>
  [...new Set(ids)].sort((a, b) => (typeof a === "number" && typeof b === "number" ? a - b : typeof a === "number" ? -1 : typeof b === "number" ? 1 : a < b ? -1 : 1));

const MARKS = { ok: "同じ", saved: "保存した", changed: "違う", missing: "無い", unlisted: "一覧に無い", unknown: "分からない" };
/** うまくいったことにするもの */
const GOOD = ["ok", "saved"];

const update = async () => {
  if (local.length === 0) throw new Error(`録画が ${path.relative(process.cwd(), FOLDER)}/ にありません。録画のあるパソコンで実行してください`);
  const next = { ...list };
  let added = 0;
  let replaced = 0;
  /** @type {(number | string)[]} */
  const changed = [];
  for (const no of sorted(chosen.length ? chosen : local)) {
    const file = localFile(no);
    if (!fs.existsSync(file)) throw new Error(`${nameOf(no)} の録画が ${path.relative(process.cwd(), file)} にありません`);
    const before = next[keyOf(no)];
    const now = await measureFile(file);
    if (before?.sha256 === now.sha256 && before.md5 === now.md5 && before.bytes === now.bytes) continue;
    // 気づかないうちに変わったものを正しいことにしないように、回を書いたときだけ直す
    if (before && !chosen.length) {
      changed.push(no);
      continue;
    }
    next[keyOf(no)] = now;
    if (before) replaced++;
    else added++;
    console.log(`${nameOf(no)} ${before ? "直した" : "足した"}: ${now.bytes.toLocaleString("ja-JP")} バイト ${now.sha256}`);
  }
  if (added + replaced > 0) writeList(next);
  console.log(`recordings: ${LIST_NAME} に ${Object.keys(next).length} 件 (足した ${added}、直した ${replaced})`);
  if (changed.length) {
    console.error(`手元の録画が一覧と違います: ${changed.map(nameOf).join("、")}。手元のものが正しければ、npm run recordings update ${changed.join(" ")} で直してください`);
    process.exitCode = 1;
  }
};

const check = async () => {
  if (!list && command !== "save") throw new Error(`一覧 (${LIST_NAME}) がまだありません。録画のあるパソコンで npm run recordings update を実行して作り、コミットしてください`);
  const listed = Object.keys(list ?? {}).flatMap((key) => idOf(key) ?? []);
  /** @type {Record<string, number>} */
  const totals = {};
  for (const no of sorted(chosen.length ? chosen : [...urls.keys(), ...listed, ...local])) {
    const entry = list?.[keyOf(no)];
    const url = urls.get(no);
    /** @type {import("../src/lib/recordings.mjs").Result} */
    let result;
    try {
      if (command === "local") result = await checkFile(localFile(no), entry);
      else if (!url) result = { status: "unknown", detail: "記事に録画の URL がありません" };
      else if (command === "save") result = await saveRemote(url, entry, localFile(no));
      else result = await (command === "r2" ? checkRemote(url, entry, localFile(no)) : checkDownload(url, entry));
    } catch (error) {
      // 1 つ読めなくても、残りは調べる
      const cause = error instanceof Error ? (error.cause instanceof Error ? error.cause : error) : undefined;
      result = { status: "unknown", detail: `読めませんでした (${cause?.message ?? error})` };
    }
    totals[result.status] = (totals[result.status] ?? 0) + 1;
    console.log(`${GOOD.includes(result.status) ? "○" : "×"} ${nameOf(no)}: ${result.detail}`);
  }
  console.log(`recordings: ${Object.entries(MARKS).flatMap(([status, mark]) => (totals[status] ? [`${mark} ${totals[status]}`] : [])).join("、")}`);
  if (totals.unlisted) console.log("一覧に無いものは、手元に録画があれば npm run recordings update で足せます");
  if (totals.unknown && command === "r2") console.log("分からないものは、npm run recordings download <回> でダウンロードして確かめられます");
  if (Object.keys(totals).some((status) => !GOOD.includes(status))) process.exitCode = 1;
};

try {
  await (command === "update" ? update() : check());
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
