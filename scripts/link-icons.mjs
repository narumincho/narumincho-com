// 記事のリンクカード (class="link-card") の先のサイトのアイコンを取得する。
// 出力: public/link-icons/<ホスト名>.webp (ICO しか無いサイトは .ico)。astro.config.mjs がカードに付ける。
// 取得済みのホストは飛ばすので、取り直したいときはファイルを消してから実行する
// 使い方: npm run link-icons
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { LINK_ICONS_DIR, linkIcon } from "../src/lib/link-icons.mjs";

/** 保存する大きさ (表示は 16px) */
const SIZE = 64;
/** これより小さいアイコンは、ほかの候補も見て大きいほうを使う */
const MIN_SIZE = 32;
const TIMEOUT = 8_000;
const CONCURRENCY = 16;

const decodeEntities = (/** @type {string} */ s) =>
  s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/gi, "'").replace(/&#x2F;/gi, "/").replace(/&amp;/g, "&");

/** @type {Map<string, string>} ホスト名 → 最初のカードの URL */
const targets = new Map();
for (const dir of ["src/content/articles", "src/content/chijoe"]) {
  for (const name of fs.readdirSync(dir)) {
    for (const [, href] of fs.readFileSync(path.join(dir, name), "utf8").matchAll(/<a class="link-card" href="(https?:[^"]+)"/g)) {
      const url = decodeEntities(href);
      const { host } = new URL(url);
      if (!targets.has(host)) targets.set(host, url);
    }
  }
}

const get = async (/** @type {string | URL} */ url) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT),
    headers: { "user-agent": "Mozilla/5.0 (compatible; link-icons)" },
  });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
};

/** HTML の <link rel="icon"> などから、アイコンの URL を良さそうな順に並べる */
const iconUrls = (/** @type {string} */ html, /** @type {string} */ pageUrl) => {
  const attr = (/** @type {string} */ tag, /** @type {string} */ name) => {
    const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
    return m && decodeEntities(m[1] ?? m[2] ?? m[3]);
  };
  const baseTag = html.match(/<base\s[^>]*>/i)?.[0];
  const base = new URL((baseTag && attr(baseTag, "href")) || pageUrl, pageUrl);
  return [...html.matchAll(/<link\s(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)]
    .flatMap(([tag]) => {
      const rel = attr(tag, "rel")?.toLowerCase().split(/\s+/) ?? [];
      const href = attr(tag, "href");
      const apple = rel.some((r) => r.startsWith("apple-touch-icon"));
      // 白い台紙に載せるので、ダークモード用の白いアイコンは使わない
      if (!href || !(apple || rel.includes("icon")) || attr(tag, "media")?.includes("dark")) return [];
      const size = Number.parseInt(attr(tag, "sizes") ?? "", 10) || 0;
      const svg = /svg/.test(attr(tag, "type") ?? "") || /\.svg(\?|$)/.test(href);
      const score = svg ? 4 : apple ? 1 : size >= SIZE ? 3 : 2;
      return URL.canParse(href, base) ? [{ url: new URL(href, base).href, score, size }] : [];
    })
    .sort((a, b) => b.score - a.score || (a.score === 3 ? a.size - b.size : b.size - a.size))
    .map(({ url }) => url);
};

/**
 * ICO に入っている画像から SIZE にいちばん合う 1 枚だけを取り出す (sharp は ICO を読めない)。
 * PNG と 32 ビットの画像は sharp に渡せる形にし、ほかの (小さい) 画像は 1 枚だけの ICO にする
 * @returns {{ ico: Buffer; size: number } | { input: Buffer; raw?: import("sharp").CreateRaw; size: number } | undefined}
 */
const pickFromIco = (/** @type {Buffer} */ buffer) => {
  if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x00010000) return undefined;
  const entries = Array.from({ length: buffer.readUInt16LE(4) }, (_, i) => 6 + i * 16)
    .filter((at) => at + 16 <= buffer.length)
    .map((at) => ({
      header: buffer.subarray(at, at + 16),
      size: buffer[at] || 256,
      bits: buffer.readUInt16LE(at + 6),
      data: buffer.subarray(buffer.readUInt32LE(at + 12), buffer.readUInt32LE(at + 12) + buffer.readUInt32LE(at + 8)),
    }))
    .filter((e) => e.data.length > 0)
    .sort((a, b) => Math.abs(a.size - SIZE) - Math.abs(b.size - SIZE) || b.bits - a.bits);
  const best = entries[0];
  if (!best) return undefined;
  if (best.data.readUInt32BE(0) === 0x89504e47) return { input: best.data, size: best.size };
  const width = best.data.readInt32LE(4);
  // 高さは透過マスクの分も合わせた 2 倍で書かれている
  const height = best.data.readInt32LE(8) / 2;
  const start = best.data.readUInt32LE(0);
  if (best.data.readUInt16LE(14) === 32 && best.data.length >= start + width * height * 4) {
    // 下の行から BGRA の順で並んでいる
    const input = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++) {
      best.data.copy(input, y * width * 4, start + (height - 1 - y) * width * 4, start + (height - y) * width * 4);
    }
    for (let i = 0; i < input.length; i += 4) [input[i], input[i + 2]] = [input[i + 2], input[i]];
    if (input.some((value, i) => i % 4 === 3 && value > 0)) return { input, raw: { width, height, channels: 4 }, size: width };
  }
  const header = Buffer.from([0, 0, 1, 0, 1, 0, ...best.header]);
  header.writeUInt32LE(header.length, 18);
  return { ico: Buffer.concat([header, best.data]), size: best.size };
};

/** 画像として読めたら、保存する形にして返す */
const readIcon = async (/** @type {string} */ url) => {
  const buffer = Buffer.from(await (await get(url)).arrayBuffer());
  const ico = pickFromIco(buffer);
  if (ico && "ico" in ico) return { ext: "ico", data: ico.ico, size: ico.size };
  if (ico?.raw) {
    const data = await sharp(ico.input, { raw: ico.raw }).resize({ width: SIZE, height: SIZE, fit: "inside", withoutEnlargement: true }).webp({ quality: 90 }).toBuffer();
    return { ext: "webp", data, size: ico.size };
  }
  const source = ico?.input ?? buffer;
  const { width = 0, height = 0, format, density = 72 } = await sharp(source).metadata();
  const svg = format === "svg";
  const image = sharp(source, svg ? { density: Math.min(2400, Math.max(72, (density * SIZE) / Math.max(width, height, 1))) } : {});
  const data = await image
    .resize({ width: SIZE, height: SIZE, fit: "inside", withoutEnlargement: !svg })
    .webp({ quality: 90 })
    .toBuffer();
  return { ext: "webp", data, size: svg ? SIZE : Math.max(width, height) };
};

const fetchIcon = async (/** @type {string} */ pageUrl) => {
  /** @type {string[]} */
  const urls = [];
  // カードのページが消えていても、トップページにアイコンがあれば使う
  for (const page of new Set([pageUrl, new URL("/", pageUrl).href])) {
    try {
      const response = await get(page);
      urls.push(...iconUrls(await response.text(), response.url));
      if (urls.length > 0) break;
    } catch {
      // 次の候補へ
    }
  }
  urls.push(new URL("/favicon.ico", pageUrl).href);
  /** @type {Awaited<ReturnType<typeof readIcon>> | undefined} */
  let best;
  for (const url of new Set(urls)) {
    const icon = await readIcon(url).catch(() => undefined);
    if (icon && icon.size > (best?.size ?? 0)) best = icon;
    if (best && best.size >= MIN_SIZE) break;
  }
  return best;
};

fs.mkdirSync(LINK_ICONS_DIR, { recursive: true });
let changed = 0;
for (const name of fs.readdirSync(LINK_ICONS_DIR)) {
  if (targets.has(path.parse(name).name)) continue;
  fs.rmSync(path.join(LINK_ICONS_DIR, name));
  changed++;
}
const queue = [...targets].filter(([host]) => !linkIcon(host));
/** @type {string[]} */
const missing = [];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [host, url] = next;
      const icon = await fetchIcon(url);
      if (!icon) {
        missing.push(host);
        continue;
      }
      fs.writeFileSync(path.join(LINK_ICONS_DIR, `${host}.${icon.ext}`), icon.data);
      changed++;
    }
  }),
);

// 記事の Markdown の変換結果は Astro がキャッシュしているので、アイコンが変わったら変換し直させる
if (changed > 0) {
  for (const cache of [".astro/data-store.json", "node_modules/.astro/data-store.json"]) fs.rmSync(cache, { force: true });
}
console.log(`link-icons: ${targets.size} sites, ${changed} changed`);
if (missing.length > 0) console.log(`アイコンが無いか、取得できなかったサイト:\n${missing.sort().map((h) => `  ${h}`).join("\n")}`);
