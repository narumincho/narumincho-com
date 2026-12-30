// 隠れ鬼と催しの Flashback の録画 (git には入れない大きな zip) が、手元と R2 で同じものかを、ハッシュ値の一覧と比べて確かめる。
// 一覧は scripts/recordings.mjs が作る
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * 一覧に書く、録画 1 つ分の値。sha256 は中身の確認に、md5 は R2 がアップロードのときに計算した値 (ETag) との比較に使う
 * @typedef {{ bytes: number; sha256: string; md5: string }} Entry
 */
/**
 * R2 でのパス (flashback/kakure-oni-01.zip) → 値
 * @typedef {Record<string, Entry>} List
 */
/**
 * saved は R2 から手元に保存したもの、unlisted は一覧に無いもの、unknown は同じかどうかを決められなかったもの
 * @typedef {{ status: "ok" | "saved" | "changed" | "missing" | "unlisted" | "unknown"; detail: string }} Result
 */

const ROOT = path.join(import.meta.dirname, "../..");
/** 一覧 (npm run recordings update で作る) */
export const RECORDINGS_PATH = path.join(ROOT, "src/data/recordings.json");
/** 手元の録画を置くところ。中は R2 のバケットと同じ形 */
export const LOCAL_DIR = path.join(ROOT, "r2-upload");

/** 隠れ鬼の回か、催しの slug (scripts/replay/games.mjs の EVENTS) から、R2 でのパスを作る */
export const keyOf = (/** @type {number | string} */ id) => `flashback/${typeof id === "number" ? `kakure-oni-${String(id).padStart(2, "0")}` : id}.zip`;
/** R2 でのパスから、回を取り出す。録画でないものは undefined */
export const numberOf = (/** @type {string} */ key) => {
  const no = Number(key.match(/^flashback\/kakure-oni-(\d+)\.zip$/)?.[1]);
  return no && keyOf(no) === key ? no : undefined;
};

/**
 * 記事の frontmatter に書いた録画の URL。回 → URL
 * @returns {Map<number, string>}
 */
export const readUrls = (articles = path.join(ROOT, "src/content/articles")) => {
  /** @type {Map<number, string>} */
  const urls = new Map();
  for (const file of fs.readdirSync(articles)) {
    const text = fs.readFileSync(path.join(articles, file), "utf8");
    const no = Number(text.match(/^slug: "kakure-oni\/(\d+)"/m)?.[1]);
    const url = text.match(/^flashback: .*?"(https:[^"]+)"/m)?.[1];
    if (no && url) urls.set(no, url);
  }
  return urls;
};

/**
 * 一覧を読む。まだ無ければ undefined
 * @returns {List | undefined}
 */
export const readList = (file = RECORDINGS_PATH) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined);

/** @param {List} list */
export const writeList = (list, file = RECORDINGS_PATH) =>
  fs.writeFileSync(file, `${JSON.stringify(Object.fromEntries(Object.entries(list).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`);

/**
 * 中身を少しずつ読んで、大きさとハッシュ値を計算する
 * @param {AsyncIterable<Uint8Array>} chunks
 * @returns {Promise<Entry>}
 */
const measure = async (chunks) => {
  const sha256 = crypto.createHash("sha256");
  const md5 = crypto.createHash("md5");
  let bytes = 0;
  for await (const chunk of chunks) {
    bytes += chunk.length;
    sha256.update(chunk);
    md5.update(chunk);
  }
  return { bytes, sha256: sha256.digest("hex"), md5: md5.digest("hex") };
};

/** @param {string} file */
export const measureFile = (file) => measure(fs.createReadStream(file));

const count = (/** @type {number} */ bytes) => `${bytes.toLocaleString("ja-JP")} バイト`;

/**
 * @param {Entry} actual
 * @param {Entry} expected
 * @returns {Result}
 */
const compare = (actual, expected) => {
  if (actual.bytes !== expected.bytes) return { status: "changed", detail: `大きさが違います (一覧 ${count(expected.bytes)}、実際 ${count(actual.bytes)})` };
  if (actual.sha256 !== expected.sha256) return { status: "changed", detail: "大きさは同じですが、中身が違います" };
  return { status: "ok", detail: "SHA-256 が同じ" };
};

/**
 * 手元の録画を一覧と比べる
 * @param {string} file
 * @param {Entry | undefined} expected
 * @returns {Promise<Result>}
 */
export const checkFile = async (file, expected) => {
  if (!fs.existsSync(file)) return { status: "missing", detail: "手元にありません" };
  if (!expected) return { status: "unlisted", detail: "一覧にありません" };
  return compare(await measureFile(file), expected);
};

const MIB = 1024 * 1024;
/** 分けてアップロードするときに、よく使われる 1 つ分の大きさ (R2 では、最後のほかは同じ大きさ) */
const PART_SIZES = [5, 8, 10, 15, 16, 20, 25, 32, 50, 64, 100].map((n) => n * MIB);

/**
 * 分けてアップロードしたときに R2 が付ける ETag。それぞれの MD5 をつなげたものの MD5 に、分けた数を付ける
 * @param {string} file
 * @param {number} partSize
 */
export const multipartEtag = async (file, partSize) => {
  const { size } = fs.statSync(file);
  const whole = crypto.createHash("md5");
  let parts = 0;
  for (let start = 0; start < size; start += partSize, parts++) {
    const part = await measure(fs.createReadStream(file, { start, end: Math.min(size, start + partSize) - 1 }));
    whole.update(Buffer.from(part.md5, "hex"));
  }
  return `${whole.digest("hex")}-${parts}`;
};

/**
 * R2 の録画を、ダウンロードせずに一覧と比べる。R2 がアップロードのときに計算したハッシュ値 (ETag) を使う
 * @param {string} url
 * @param {Entry | undefined} expected
 * @param {string} file 手元の録画。分けてアップロードしたものを確かめるときだけ読む
 * @returns {Promise<Result>}
 */
export const checkRemote = async (url, expected, file) => {
  // 圧縮して返されると、大きさと ETag が変わることがある
  const response = await fetch(url, { method: "HEAD", headers: { "accept-encoding": "identity" }, signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return { status: "missing", detail: "R2 にありません" };
  if (!response.ok) return { status: "unknown", detail: `R2 から ${response.status} が返りました` };
  if (!expected) return { status: "unlisted", detail: "一覧にありません" };

  const length = response.headers.get("content-length");
  if (length !== null && Number(length) !== expected.bytes) {
    return { status: "changed", detail: `大きさが違います (一覧 ${count(expected.bytes)}、R2 ${count(Number(length))})` };
  }
  const [, md5, parts] = response.headers.get("etag")?.match(/^(?:W\/)?"?([0-9a-f]{32})(?:-(\d+))?"?$/i) ?? [];
  if (!md5) return { status: "unknown", detail: "R2 からハッシュ値が返りませんでした" };
  if (!parts) {
    return md5.toLowerCase() === expected.md5 ? { status: "ok", detail: "R2 の MD5 が同じ" } : { status: "changed", detail: "R2 の MD5 が違います" };
  }

  // 分けてアップロードしたものは、ファイル全体の MD5 が分からない。手元に同じ録画があれば、同じ分け方で計算して比べる
  if ((await checkFile(file, expected)).status === "ok") {
    for (const partSize of PART_SIZES) {
      if (Math.ceil(expected.bytes / partSize) !== Number(parts)) continue;
      if ((await multipartEtag(file, partSize)) === `${md5.toLowerCase()}-${parts}`) return { status: "ok", detail: `R2 の ETag が同じ (${partSize / MIB} MiB ずつ ${parts} 個)` };
    }
  }
  return { status: "unknown", detail: `${parts} 個に分けてアップロードされていて、R2 のハッシュ値からは決められません` };
};

/**
 * R2 の録画をダウンロードして、一覧と比べる (ファイルには保存しない)
 * @param {string} url
 * @param {Entry | undefined} expected
 * @returns {Promise<Result>}
 */
export const checkDownload = async (url, expected) => {
  if (!expected) return { status: "unlisted", detail: "一覧にありません" };
  const response = await fetch(url, { headers: { "accept-encoding": "identity" } });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    return response.status === 404 ? { status: "missing", detail: "R2 にありません" } : { status: "unknown", detail: `R2 から ${response.status} が返りました` };
  }
  return compare(await measure(Readable.fromWeb(/** @type {import("node:stream/web").ReadableStream} */ (response.body))), expected);
};

/**
 * R2 の録画をダウンロードして、手元に保存する。手元にあるものは、中身が違っていても上書きしない。
 * 途中で止まったものや、一覧や R2 のハッシュ値と違うものは残さない
 * @param {string} url
 * @param {Entry | undefined} expected
 * @param {string} file 保存するところ
 * @returns {Promise<Result>}
 */
export const saveRemote = async (url, expected, file) => {
  if (fs.existsSync(file)) {
    const result = await checkFile(file, expected);
    if (result.status === "ok") return { status: "ok", detail: "手元にもうあります (SHA-256 が同じ)" };
    return { ...result, detail: `手元にもうあるので、保存しませんでした (${result.detail})` };
  }
  const response = await fetch(url, { headers: { "accept-encoding": "identity" } });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    return response.status === 404 ? { status: "missing", detail: "R2 にありません" } : { status: "unknown", detail: `R2 から ${response.status} が返りました` };
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.part`;
  try {
    await pipeline(Readable.fromWeb(/** @type {import("node:stream/web").ReadableStream} */ (response.body)), fs.createWriteStream(part));
    const actual = await measureFile(part);
    if (expected) {
      const result = compare(actual, expected);
      if (result.status !== "ok") return { ...result, detail: `保存しませんでした。${result.detail}` };
    } else {
      // 一覧に無いときは、R2 が持つハッシュ値と比べて、正しくダウンロードできたことだけを確かめる
      const md5 = response.headers.get("etag")?.match(/^(?:W\/)?"?([0-9a-f]{32})"?$/i)?.[1];
      if (md5 && md5.toLowerCase() !== actual.md5) return { status: "changed", detail: "保存しませんでした。ダウンロードしたものの MD5 が、R2 のものと違います" };
    }
    fs.renameSync(part, file);
    return { status: "saved", detail: `保存しました (${count(actual.bytes)}、${expected ? "SHA-256 が一覧と同じ" : "一覧にはありません"})` };
  } finally {
    fs.rmSync(part, { force: true });
  }
};
