// 縮小画像 (サムネイル) の情報を扱う。scripts/thumbnails.mjs が作った manifest を読む。
// astro.config.mjs (記事の Markdown) とトップページの両方から使う
import fs from "node:fs";
import path from "node:path";

/** 作る幅。いちばん大きいものより小さい画像は、元の幅のものも作る */
export const THUMB_WIDTHS = [320, 640, 1024, 1600];

/** 縮小画像の元にする画像のディレクトリ (public からの相対) */
export const SOURCE_DIRS = ["notion", "assets"];

/**
 * 作った縮小画像と manifest の置き場所 (公開しないので public の外)。
 * node_modules/.astro は Workers Builds のビルドキャッシュに入るので、キャッシュが有効なら次のビルドで使い回せる
 */
export const CACHE_DIR = path.resolve("node_modules/.astro/thumbs");
export const MANIFEST_PATH = path.join(CACHE_DIR, "manifest.json");

/**
 * hash は元の画像の中身と作り方から決まる。variants は小さい順の、幅と URL
 * @typedef {{ hash: string; width: number; height: number; variants: [width: number, url: string][] }} ThumbInfo
 * @type {Record<string, ThumbInfo> | undefined}
 */
let manifest;

/** @returns {Record<string, ThumbInfo>} */
export const loadManifest = () => {
  manifest ??= fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"))
    : {};
  return /** @type {Record<string, ThumbInfo>} */ (manifest);
};

/**
 * /notion/a.webp → /thumbs/notion/a-640.1a2b3c4d.avif
 * (中身が変われば URL も変わるので、ブラウザにずっとキャッシュさせられる。public/_headers)
 * @param {string} src
 * @param {number} width
 * @param {string} hash
 */
export const thumbPath = (src, width, hash) =>
  `/thumbs${src.replace(/\.[^./]+$/, "")}-${width}.${hash}.avif`;

/**
 * 画像の src から、srcset 付きの img 属性を作る。縮小画像がなければ src だけ。
 * src は元の画像のままで、AVIF を表示できない古いブラウザで使う (src/layouts/BaseLayout.astro)
 * @param {string} src
 * @returns {{ src: string; srcset?: string; width?: number; height?: number }}
 */
export const responsiveImage = (src) => {
  const info = loadManifest()[src];
  if (!info) return { src };
  const srcset = info.variants.map(([width, url]) => `${url} ${width}w`).join(", ");
  return { src, srcset, width: info.width, height: info.height };
};
