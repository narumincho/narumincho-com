// Minecraft のユーザーの顔と全身の画像。scripts/minecraft-skins.mjs が取得したものを使う。
// まだ取得していないユーザーは mc-heads.net の画像にする (本人のスキンでなく初期スキンが返ることがある)
import fs from "node:fs";
import path from "node:path";

/** 取得済みのユーザー (UUID → スキンの画像の番号) */
export const SKINS_PATH = path.resolve("src/data/minecraft-skins.json");

/** 画像の置き場所 */
export const SKINS_DIR = path.resolve("public/minecraft-skins");

/** @type {Record<string, string>} */
const skins = fs.existsSync(SKINS_PATH) ? JSON.parse(fs.readFileSync(SKINS_PATH, "utf8")) : {};

/**
 * 顔の画像 (64 × 64)
 * @param {string} uuid
 */
export const minecraftAvatar = (uuid) =>
  uuid in skins ? `/minecraft-skins/head/${uuid}.webp` : `https://mc-heads.net/avatar/${uuid}/64`;

/**
 * 全身の画像 (幅 240)
 * @param {string} uuid
 */
export const minecraftBody = (uuid) =>
  uuid in skins ? `/minecraft-skins/body/${uuid}.webp` : `https://mc-heads.net/body/${uuid}/240`;
