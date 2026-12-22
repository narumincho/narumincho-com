// リンク切れの外部リンク。scripts/dead-links.mjs が調べた結果を読む
import fs from "node:fs";
import path from "node:path";

/** リンク切れの URL の一覧 (JSON の配列) */
export const DEAD_LINKS_PATH = path.resolve("src/data/dead-links.json");

/** @type {ReadonlySet<string>} */
const deadLinks = new Set(fs.existsSync(DEAD_LINKS_PATH) ? JSON.parse(fs.readFileSync(DEAD_LINKS_PATH, "utf8")) : []);

/** リンク切れのリンクに付けるクラス (見た目は src/styles/style.css) */
export const DEAD_LINK_CLASS = "dead-link";

/** @param {string} url */
export const isDeadLink = (url) => deadLinks.has(url);
