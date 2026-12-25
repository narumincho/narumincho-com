// サイト内のアプリで使う Web フォントを、アプリに出てくる文字だけにして public/fonts/ に置く。
// Google Fonts をそのまま読み込むと、日本語のフォントは細かく分かれた数十個のファイルになり、巨大数バトルでは 3 MB 近くになっていた。
// 出力: public/fonts/<アプリ>.css、public/fonts/<アプリ>/<書体>-<太さ>.<ハッシュ>.woff2、src/data/app-font-chars.json
// アプリの文を直したら npm run app-fonts を実行する (足りない文字があると npm run test が失敗する)
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { APP_FONT_CHARS_PATH, APP_FONTS, appChars } from "../src/lib/app-fonts.mjs";

/** ブラウザを名乗らないと、woff2 ではなく TrueType が返る */
const HEADERS = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" };
const outDir = path.resolve("public/fonts");

const get = async (/** @type {string} */ url) => {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${res.status} ${url.slice(0, 200)}`);
  return Buffer.from(await res.arrayBuffer());
};

/** @type {Record<string, string>} */
const included = {};
for (const [app, { families }] of Object.entries(APP_FONTS)) {
  const chars = appChars(app);
  const dir = path.join(outDir, app);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  const faces = await Promise.all(families.map(async (family) => {
    const url = `https://fonts.googleapis.com/css2?family=${family.replaceAll(" ", "+")}&display=swap&text=${encodeURIComponent(chars)}`;
    const css = (await get(url)).toString("utf8");
    const blocks = [...css.matchAll(/@font-face \{[^}]*?font-family: '([^']+)';[^}]*?font-weight: ([\d ]+);[^}]*?url\((https:[^)]+)\) format\('woff2'\);[^}]*\}/g)];
    if (blocks.length === 0) throw new Error(`${family} の CSS を読めませんでした: ${css.slice(0, 200)}`);
    return Promise.all(blocks.map(async ([, name, weight, src]) => {
      const font = await get(/** @type {string} */ (src));
      return { name: /** @type {string} */ (name), weight: /** @type {string} */ (weight), font };
    }));
  }));

  /** 可変フォントは、太さを変えても同じファイルが返るので、1 つにまとめる @type {Map<string, { name: string; weights: string[]; font: Buffer }>} */
  const files = new Map();
  for (const { name, weight, font } of faces.flat()) {
    const hash = createHash("sha256").update(font).digest("hex").slice(0, 8);
    const file = files.get(name + hash);
    if (file) file.weights.push(weight);
    else files.set(name + hash, { name, weights: [weight], font });
  }

  const rules = [...files].map(([key, { name, weights, font }]) => {
    const hash = key.slice(-8);
    const fileName = `${name.toLowerCase().replaceAll(" ", "-")}-${weights.join("-")}.${hash}.woff2`;
    fs.writeFileSync(path.join(dir, fileName), font);
    const weight = weights.length > 1 ? `${weights[0]} ${weights.at(-1)}` : weights[0];
    return `@font-face{font-family:"${name}";font-weight:${weight};font-display:swap;src:url("/fonts/${app}/${fileName}") format("woff2")}\n`;
  });
  fs.writeFileSync(path.join(outDir, `${app}.css`), `/* npm run app-fonts で作ったもの。ライセンスは /fonts/LICENSE.txt */\n${rules.join("")}`);
  included[app] = chars;
  const size = [...files.values()].reduce((sum, { font }) => sum + font.length, 0);
  console.log(`${app}: ${[...chars].length} 文字、${files.size} ファイル、${(size / 1024).toFixed(0)} KB`);
}
fs.writeFileSync(APP_FONT_CHARS_PATH, `${JSON.stringify(included, null, 2)}\n`);
