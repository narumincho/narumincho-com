// サイト内のアプリ (/apps/<名前>/) で使う Web フォント。
// scripts/app-fonts.mjs が、アプリに出てくる文字だけのフォントを public/fonts/ に作る
import fs from "node:fs";
import path from "node:path";

/** 使う文字の一覧 (npm run app-fonts で更新)。src/lib/app-fonts.test.ts が、足りない文字が無いかを確かめる */
export const APP_FONT_CHARS_PATH = path.resolve("src/data/app-font-chars.json");

/**
 * sources はアプリの文が入っているファイル (ディレクトリなら中のもの全部)、families は Google Fonts の css2 の family の書き方
 * @type {Record<string, { sources: string[]; families: string[] }>}
 */
export const APP_FONTS = {
  "large-number-battle": {
    sources: ["public/apps/large-number-battle/index.html", "src/i18n/apps/large-number-battle.txt"],
    families: ["BIZ UDPGothic:wght@700", "Klee One:wght@400;600", "Inter:wght@500;800", "Zen Kaku Gothic New:wght@500;700", "Source Sans 3:wght@400;500;600;700"],
  },
  megaminx: {
    sources: ["public/apps/megaminx/index.html", "src/i18n/apps/megaminx.txt"],
    families: ["Zen Kaku Gothic New:wght@400;700", "Source Sans 3:wght@400;700"],
  },
  "gnosia-solver": {
    sources: ["src/gnosia-solver"],
    families: ["Chakra Petch:wght@400;600;700", "Noto Sans JP:wght@400;500;700", "Source Sans 3:wght@400;500;700"],
  },
};

/** @returns {string[]} */
const filesOf = (/** @type {string} */ source) =>
  fs.statSync(source).isFile()
    ? [source]
    : fs.readdirSync(source, { recursive: true, encoding: "utf8" })
      .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
      .map((name) => path.join(source, name));

/**
 * アプリに出てくる文字を、重なりなしで文字コードの順に並べたもの。数字や英字は計算して出すこともあるので、ASCII は全部入れる
 * @param {string} app
 * @returns {string}
 */
export const appChars = (app) => {
  const chars = new Set(Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i)));
  for (const file of (APP_FONTS[app]?.sources ?? []).flatMap(filesOf)) {
    for (const char of fs.readFileSync(file, "utf8")) {
      if (!/[\p{Cc}\p{Cs}\p{Co}]/u.test(char)) chars.add(char);
    }
  }
  return [...chars].sort((a, b) => /** @type {number} */ (a.codePointAt(0)) - /** @type {number} */ (b.codePointAt(0))).join("");
};
