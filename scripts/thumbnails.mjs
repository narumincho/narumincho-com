// public/notion と public/assets の画像から、表示サイズに合わせた縮小画像を作る。
// 元の画像にはロスレスの WebP が多くて重いので、縮小しないときも、元の幅のまま AVIF にしたものを使う。
// 出力: public/thumbs/<元のパス>-<幅>.<ハッシュ>.avif (git 管理外)
// npm run dev / npm run build の前に自動で実行される。作成済みのものは作り直さない
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { CACHE_DIR, MANIFEST_PATH, SOURCE_DIRS, THUMB_WIDTHS, thumbPath } from "../src/lib/thumbs.mjs";

const publicDir = path.resolve("public");
const outDir = path.join(publicDir, "thumbs");
const RASTER = /\.(webp|png|jpe?g)$/i;
/** effort を 4 にしても大きさはほとんど変わらず、時間は 7 倍かかる */
const AVIF = { quality: 55, effort: 2 };

/** @typedef {import("../src/lib/thumbs.mjs").ThumbInfo} ThumbInfo */

/** @type {Record<string, ThumbInfo>} */
const previous = fs.existsSync(MANIFEST_PATH) ? JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) : {};
let created = 0;
const started = performance.now();

/** /thumbs/… の URL から、作った画像を取っておく場所 */
const cacheFile = (/** @type {string} */ url) => path.join(CACHE_DIR, url.slice("/thumbs/".length));
const isThumb = (/** @type {string} */ url) => url.startsWith("/thumbs/");

/** @returns {Promise<ThumbInfo | undefined>} */
const makeThumbs = async (/** @type {string} */ src) => {
  const original = fs.readFileSync(path.join(publicDir, src));
  const hash = createHash("sha256").update(original).update(JSON.stringify([AVIF, THUMB_WIDTHS])).digest("hex").slice(0, 8);
  const prev = previous[src];
  if (prev?.hash === hash && prev.variants.every(([, url]) => !isThumb(url) || fs.existsSync(cacheFile(url)))) return prev;

  const meta = await sharp(original).metadata();
  // アニメーション画像は縮小すると動かなくなるので対象外
  if (!meta.width || !meta.height || (meta.pages ?? 1) > 1) return undefined;
  const widths = THUMB_WIDTHS.filter((w) => w < meta.width * 0.9);
  if (!widths.includes(/** @type {number} */ (THUMB_WIDTHS.at(-1)))) widths.push(meta.width);

  /** @type {ThumbInfo["variants"]} */
  const variants = [];
  for (const width of widths) {
    const thumb = await sharp(original).resize({ width }).avif(AVIF).toBuffer();
    // 単純な絵は、ロスレスの元の画像のほうが軽いことがある
    if (width === meta.width && thumb.length >= original.length) {
      variants.push([width, src]);
      continue;
    }
    const url = thumbPath(src, width, hash);
    fs.mkdirSync(path.dirname(cacheFile(url)), { recursive: true });
    fs.writeFileSync(cacheFile(url), thumb);
    variants.push([width, url]);
    created++;
  }
  return { hash, width: meta.width, height: meta.height, variants };
};

const sources = SOURCE_DIRS.filter((dir) => fs.existsSync(path.join(publicDir, dir))).flatMap((dir) =>
  fs.readdirSync(path.join(publicDir, dir)).filter((name) => RASTER.test(name)).map((name) => `/${dir}/${name}`),
);

// 1 枚ずつは 1 スレッドで作り、CPU の数だけ並べる (AVIF は 1 枚の中では並列にしにくい)
sharp.concurrency(1);
/** @type {(ThumbInfo | undefined)[]} */
const infos = new Array(sources.length);
let next = 0;
await Promise.all(Array.from({ length: os.availableParallelism() }, async () => {
  while (next < sources.length) {
    const i = next++;
    infos[i] = await makeThumbs(/** @type {string} */ (sources[i]));
  }
}));

/** @type {Record<string, ThumbInfo>} */
const manifest = {};
sources.forEach((src, i) => {
  const info = infos[i];
  if (info) manifest[src] = info;
});

// public/thumbs と置き場所を、今の画像に使うものだけにする
const urls = new Set(Object.values(manifest).flatMap(({ variants }) => variants.map(([, url]) => url)).filter(isThumb));
for (const dir of [outDir, CACHE_DIR]) {
  if (!fs.existsSync(dir)) continue;
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    const url = `/thumbs/${path.relative(dir, file).split(path.sep).join("/")}`;
    if (entry.isFile() && file !== MANIFEST_PATH && !urls.has(url)) fs.rmSync(file);
  }
}
for (const url of urls) {
  const out = path.join(publicDir, url);
  if (fs.existsSync(out)) continue;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(cacheFile(url), out);
}

// 記事の Markdown の変換結果は Astro がキャッシュしていて、画像の srcset もその中に入る。
// 縮小画像の構成が変わったらキャッシュを消して、記事を変換し直させる
const changed = (/** @type {string} */ src) => previous[src]?.hash !== manifest[src]?.hash;
if (Object.keys({ ...previous, ...manifest }).some(changed)) {
  for (const cache of [".astro/data-store.json", "node_modules/.astro/data-store.json"]) {
    fs.rmSync(cache, { force: true });
  }
  console.log("thumbnails: changed, cleared Astro content cache");
}

fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest));
console.log(`thumbnails: ${Object.keys(manifest).length} images, ${created} created (${((performance.now() - started) / 1000).toFixed(1)}s)`);
