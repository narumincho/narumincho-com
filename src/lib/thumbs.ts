// 縮小画像 (サムネイル) の情報を扱う。scripts/thumbnails.ts が作った manifest を読む。
// astro.config.ts (記事の Markdown) とトップページの両方から使う
import fs from "node:fs";
import path from "node:path";

/** 作る幅。いちばん大きいものより小さい画像は、元の幅のものも作る */
export const THUMB_WIDTHS: ReadonlyArray<number> = [320, 640, 1024, 1600];

/** 縮小画像の元にする画像のディレクトリ (public からの相対) */
export const SOURCE_DIRS: ReadonlyArray<string> = ["notion", "assets"];

/**
 * 作った縮小画像と manifest の置き場所 (公開しないので public の外)。
 * node_modules/.astro は Workers Builds のビルドキャッシュに入るので、キャッシュが有効なら次のビルドで使い回せる
 */
export const CACHE_DIR = path.resolve("node_modules/.astro/thumbs");
export const MANIFEST_PATH = path.join(CACHE_DIR, "manifest.json");

/** hash は元の画像の中身と作り方から決まる。variants は小さい順の、幅と URL */
export interface ThumbInfo {
  hash: string;
  width: number;
  height: number;
  variants: [width: number, url: string][];
}

let manifest: Record<string, ThumbInfo> | undefined;

export const loadManifest = (): Record<string, ThumbInfo> => {
  manifest ??= fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"))
    : {};
  return manifest!;
};

/**
 * /notion/a.webp → /thumbs/notion/a-640.1a2b3c4d.avif
 * (中身が変われば URL も変わるので、ブラウザにずっとキャッシュさせられる。public/_headers)
 */
export const thumbPath = (src: string, width: number, hash: string) =>
  `/thumbs${src.replace(/\.[^./]+$/, "")}-${width}.${hash}.avif`;

/**
 * 画像の src から、srcset 付きの img 属性を作る。縮小画像がなければ src だけ。
 * src は元の画像のままで、AVIF を表示できない古いブラウザで使う (src/layouts/BaseLayout.astro)
 */
export const responsiveImage = (src: string): { src: string; srcset?: string; width?: number; height?: number } => {
  const info = loadManifest()[src];
  if (!info) return { src };
  const srcset = info.variants.map(([width, url]) => `${url} ${width}w`).join(", ");
  return { src, srcset, width: info.width, height: info.height };
};
