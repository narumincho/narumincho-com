// public/notion と public/assets の画像から、表示サイズに合わせた縮小画像を作る。
// 出力: public/thumbs/<元のパス>-<幅>.webp (git 管理外)
// npm run dev / npm run build の前に自動で実行される。作成済みのものは作り直さない
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { MANIFEST_PATH, SOURCE_DIRS, THUMB_WIDTHS, thumbPath } from "../src/lib/thumbs.mjs";

const publicDir = path.resolve("public");
const RASTER = /\.(webp|png|jpe?g)$/i;

/** @type {Record<string, import("../src/lib/thumbs.mjs").ThumbInfo>} */
const previous = fs.existsSync(MANIFEST_PATH) ? JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) : {};
/** @type {typeof previous} */
const manifest = {};
let created = 0;
const started = performance.now();

for (const dir of SOURCE_DIRS) {
  const abs = path.join(publicDir, dir);
  if (!fs.existsSync(abs)) continue;
  for (const name of fs.readdirSync(abs)) {
    if (!RASTER.test(name)) continue;
    const src = `/${dir}/${name}`;
    const file = path.join(abs, name);
    const mtime = fs.statSync(file).mtimeMs;
    const prev = previous[src];
    if (prev && prev.mtime === mtime && prev.variants.every((w) => fs.existsSync(path.join(publicDir, thumbPath(src, w))))) {
      manifest[src] = prev;
      continue;
    }
    const meta = await sharp(file).metadata();
    // アニメーション画像は縮小すると動かなくなるので対象外
    if (!meta.width || !meta.height || (meta.pages ?? 1) > 1) continue;
    const variants = THUMB_WIDTHS.filter((w) => w < meta.width * 0.9);
    for (const w of variants) {
      const out = path.join(publicDir, thumbPath(src, w));
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await sharp(file).resize({ width: w }).webp({ quality: 78, effort: 5 }).toFile(out);
      created++;
    }
    manifest[src] = { width: meta.width, height: meta.height, variants, mtime };
  }
}

// 記事の Markdown の変換結果は Astro がキャッシュしていて、画像の srcset もその中に入る。
// 縮小画像の構成が変わったらキャッシュを消して、記事を変換し直させる
const changed = (/** @type {string} */ src) =>
  JSON.stringify(previous[src]?.variants) !== JSON.stringify(manifest[src]?.variants);
if (Object.keys({ ...previous, ...manifest }).some(changed)) {
  for (const cache of [".astro/data-store.json", "node_modules/.astro/data-store.json"]) {
    fs.rmSync(cache, { force: true });
  }
  console.log("thumbnails: changed, cleared Astro content cache");
}

fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest));
console.log(`thumbnails: ${Object.keys(manifest).length} images, ${created} created (${((performance.now() - started) / 1000).toFixed(1)}s)`);
