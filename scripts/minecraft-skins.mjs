// Minecraft のユーザーの今のスキンを Mojang から取得し、顔と全身の画像を public/minecraft-skins/ に保存する。
// mc-heads.net に UUID で頼むと、本人のスキンでなく初期スキンが返ることがあるため、スキンの画像の番号を Mojang に聞いて使う
// 使い方: npm run minecraft-skins (ユーザーを足したときや、スキンが変わったとき)
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { SKINS_DIR, SKINS_PATH } from "../src/lib/minecraft-skins.mjs";

const HEAD_SIZE = 64;
const BODY_WIDTH = 240;
const TIMEOUT = 10_000;
const CONCURRENCY = 4;
/** Mojang に断られたとき (429) に待つ時間と回数 */
const RETRY_DELAY = 10_000;
const RETRIES = 6;

const get = async (/** @type {string} */ url) => {
  for (let i = 0; ; i++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
    if (response.ok) return response;
    if (response.status !== 429 || i === RETRIES) throw new Error(`${response.status} ${url}`);
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
  }
};
const getImage = async (/** @type {string} */ url) => Buffer.from(await (await get(url)).arrayBuffer());

/** スキンの画像の番号。初期スキンのままなら undefined */
const skinHash = async (/** @type {string} */ uuid) => {
  const profile = await (await get(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid.replaceAll("-", "")}`)).json();
  const textures = profile.properties.find((/** @type {{ name: string }} */ p) => p.name === "textures").value;
  /** @type {string | undefined} */
  const url = JSON.parse(Buffer.from(textures, "base64").toString("utf8")).textures.SKIN?.url;
  return url?.split("/").at(-1);
};

/** スキンの画像から、正面の顔に帽子のレイヤーを重ねて切り出す */
const drawHead = async (/** @type {Buffer} */ skin) => {
  // 1 ピクセルが 1 ドットでない (大きい) スキンもある
  const dot = ((await sharp(skin).metadata()).width ?? 64) / 64;
  const part = (/** @type {number} */ x) =>
    sharp(skin).ensureAlpha().extract({ left: x * dot, top: 8 * dot, width: 8 * dot, height: 8 * dot });
  const face = await part(8).flatten({ background: "#000000" }).png().toBuffer();
  // 透明なところが無い帽子は、古い形式のスキンの塗りつぶしなので、ゲームと同じように使わない
  const hatIsFilled = (await part(40).stats()).isOpaque;
  const head = hatIsFilled ? face : await sharp(face).composite([{ input: await part(40).png().toBuffer() }]).png().toBuffer();
  return sharp(head).resize(HEAD_SIZE, HEAD_SIZE, { kernel: "nearest" }).webp({ lossless: true }).toBuffer();
};

/** @type {{ uuid: string; name: string }[]} */
const users = JSON.parse(fs.readFileSync("src/data/minecraft-users.json", "utf8"));
/** @type {Record<string, string>} */
const previous = fs.existsSync(SKINS_PATH) ? JSON.parse(fs.readFileSync(SKINS_PATH, "utf8")) : {};
/** @type {typeof previous} */
const skins = {};
/** @type {string[]} */
const messages = [];
let updated = 0;

const file = (/** @type {"head" | "body"} */ kind, /** @type {string} */ uuid) => path.join(SKINS_DIR, kind, `${uuid}.webp`);
fs.mkdirSync(path.join(SKINS_DIR, "head"), { recursive: true });
fs.mkdirSync(path.join(SKINS_DIR, "body"), { recursive: true });

const queue = [...users];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let user = queue.shift(); user; user = queue.shift()) {
      const { uuid, name } = user;
      try {
        const hash = await skinHash(uuid);
        if (!hash) {
          messages.push(`${name}: 初期スキンのまま`);
          continue;
        }
        if (previous[uuid] !== hash || !fs.existsSync(file("head", uuid)) || !fs.existsSync(file("body", uuid))) {
          const [skin, body] = await Promise.all([
            getImage(`https://textures.minecraft.net/texture/${hash}`),
            getImage(`https://mc-heads.net/body/${hash}/${BODY_WIDTH}`),
          ]);
          fs.writeFileSync(file("head", uuid), await drawHead(skin));
          fs.writeFileSync(file("body", uuid), await sharp(body).webp({ lossless: true }).toBuffer());
          updated++;
        }
        skins[uuid] = hash;
      } catch (error) {
        // 取れなかったら、前に取得したものを残す
        if (previous[uuid]) skins[uuid] = previous[uuid];
        messages.push(`${name}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }),
);

for (const kind of /** @type {const} */ (["head", "body"])) {
  for (const name of fs.readdirSync(path.join(SKINS_DIR, kind))) {
    if (!(path.parse(name).name in skins)) fs.rmSync(path.join(SKINS_DIR, kind, name));
  }
}
// ユーザーの一覧と同じ順にして、差分を見やすくする
const json = `${JSON.stringify(Object.fromEntries(users.flatMap(({ uuid }) => (skins[uuid] ? [[uuid, skins[uuid]]] : []))), null, 2)}\n`;
if (!fs.existsSync(SKINS_PATH) || fs.readFileSync(SKINS_PATH, "utf8") !== json) {
  fs.writeFileSync(SKINS_PATH, json);
  // 記事の Markdown の変換結果は Astro がキャッシュしているので、変わったら変換し直させる
  for (const cache of [".astro/data-store.json", "node_modules/.astro/data-store.json"]) fs.rmSync(cache, { force: true });
}
console.log(`minecraft-skins: ${Object.keys(skins).length} / ${users.length} users, ${updated} updated`);
if (messages.length > 0) console.log(messages.map((m) => `  ${m}`).join("\n"));
