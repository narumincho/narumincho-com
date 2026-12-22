// リンクカードに付けるサイトのアイコン。scripts/link-icons.mjs が取得したファイルを探す
import fs from "node:fs";
import path from "node:path";

/** アイコンの置き場所 */
export const LINK_ICONS_DIR = path.resolve("public/link-icons");

/**
 * ホスト名からアイコンの URL を引く。無ければ undefined
 * @param {string} host
 */
export const linkIcon = (host) => {
  const name = [`${host}.webp`, `${host}.ico`].find((file) => fs.existsSync(path.join(LINK_ICONS_DIR, file)));
  return name && `/link-icons/${name}`;
};
