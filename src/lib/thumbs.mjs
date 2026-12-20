// 縮小画像 (サムネイル) の情報を扱う。scripts/thumbnails.mjs が作った manifest を読む。
// astro.config.mjs (記事の Markdown) とトップページの両方から使う
import fs from "node:fs";
import path from "node:path";

/** 作る幅 */
export const THUMB_WIDTHS = [320, 640, 1024, 1600];

/** 縮小画像の元にする画像のディレクトリ (public からの相対) */
export const SOURCE_DIRS = ["notion", "assets"];

/** manifest の場所 (公開しないので public の外) */
export const MANIFEST_PATH = path.resolve("node_modules/.cache/thumbs/manifest.json");

/**
 * @typedef {{ width: number; height: number; variants: number[] }} ThumbInfo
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
 * /notion/a.webp → /thumbs/notion/a-640.webp
 * @param {string} src
 * @param {number} width
 */
export const thumbPath = (src, width) =>
  `/thumbs${src.replace(/\.[^./]+$/, "")}-${width}.webp`;

/**
 * 画像の src から、srcset 付きの img 属性を作る。縮小画像がなければ src だけ
 * @param {string} src
 * @returns {{ src: string; srcset?: string; width?: number; height?: number }}
 */
export const responsiveImage = (src) => {
  const info = loadManifest()[src];
  if (!info) return { src };
  const largest = THUMB_WIDTHS.at(-1) ?? 0;
  const srcset = [
    ...info.variants.map((w) => `${thumbPath(src, w)} ${w}w`),
    // いちばん大きい縮小画像があるなら、それより大きい元の画像は候補にしない
    ...(info.variants.includes(largest) ? [] : [`${src} ${info.width}w`]),
  ].join(", ");
  return { src, srcset, width: info.width, height: info.height };
};
