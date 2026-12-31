// public/apps/<名前>/index.html のアプリを、英語とエスペラント語に訳したページを作る。
// アプリは 1 つの HTML で動くので、HTML と JavaScript の中の日本語の部分を、src/i18n/apps/<名前>.txt の訳に置き換える。
//
// 訳のファイルは、次の 3 行を 1 組にして、空の行で区切る。# で始まる行は読まない
//   ja: 元の HTML にある文 (前後のタグやコードを含めてもよい。語順が変わるときは、まるごと 1 つの式にする)
//   en: 英語
//   eo: エスペラント語 (英語と同じなら en と eo の代わりに both: と書く)
// 訳さなくてよいところは、始まりを skip-from:、終わりを skip-to: に書く
import fs from "node:fs";
import path from "node:path";
import { LANG_NAMES, LANGS, langPath, type TranslatedLang } from "../i18n/lang.ts";
import { siteData } from "../data/siteData.ts";

/** 訳したページを作るアプリ。GNOSIA SOLVER は src/gnosia-solver/ の中で訳している */
export const TRANSLATED_APPS = ["large-number-battle", "megaminx"] as const;

export type TranslatedApp = (typeof TRANSLATED_APPS)[number];

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff\u{20000}-\u{2ffff}]/u;

interface Dictionary {
  /** 日本語 → 訳 */
  entries: ReadonlyMap<string, Readonly<Record<TranslatedLang, string>>>;
  skip: ReadonlyArray<readonly [from: string, to: string]>;
}

/** 訳のファイルを読む */
export const parseDictionary = (text: string): Dictionary => {
  const entries = new Map<string, Record<TranslatedLang, string>>();
  const skip: [string, string][] = [];
  for (const block of text.split(/\n(?:[ \t]*\n)+/)) {
    const lines = block.split("\n").filter((line) => line !== "" && !line.startsWith("#"));
    if (lines.length === 0) continue;
    const fields = Object.fromEntries(lines.map((line) => {
      const [, name, value] = line.match(/^(ja|en|eo|both|skip-from|skip-to): (.*)$/) ?? [];
      if (name === undefined || value === undefined) throw new Error(`アプリの訳を読めません: ${line}`);
      return [name, value];
    }));
    if (fields["skip-from"] && fields["skip-to"]) {
      skip.push([fields["skip-from"], fields["skip-to"]]);
      continue;
    }
    const { ja, en = fields.both, eo = fields.both } = fields;
    if (!ja || en === undefined || eo === undefined) throw new Error(`アプリの訳に足りないものがあります: ${block}`);
    if (entries.has(ja)) throw new Error(`アプリの訳に、同じ文が 2 つあります: ${ja}`);
    entries.set(ja, { en, eo });
  }
  return { entries, skip };
};

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface AppPage {
  html: string;
  /** 使わなかった訳 (元の文が変わったもの) */
  unused: ReadonlyArray<string>;
  /** 日本語が残っている行 */
  untranslated: ReadonlyArray<string>;
}

/** アプリの HTML を、その言語のページにする */
export const translateApp = (html: string, { entries, skip }: Dictionary, app: string, lang: TranslatedLang): AppPage => {
  // 長い文から先に当てはめるので、短い文が長い文の一部でも混ざらない
  const pattern = new RegExp([...entries.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|"), "g");
  const used = new Set<string>();
  const translated = html.replace(pattern, (ja) => {
    used.add(ja);
    return entries.get(ja)![lang];
  });

  const appPath = `/apps/${app}/`;
  const url = `${siteData.url}${appPath}`;
  const localUrl = `${siteData.url}${langPath(lang, appPath)}`;
  const page = translated
    .replace('<html lang="ja"', `<html lang="${lang}"`)
    .replaceAll(siteData.title.ja, siteData.title[lang])
    .replace('content="ja_JP"', `content="${{ en: "en_US", eo: "eo_EO" }[lang]}"`)
    .replace(`<link rel="canonical" href="${url}">`, `<link rel="canonical" href="${localUrl}">`)
    .replace(`<meta property="og:url" content="${url}">`, `<meta property="og:url" content="${localUrl}">`)
    .replaceAll(`<a href="/${app}/">`, `<a href="${langPath(lang, `/${app}/`)}">`)
    // ほかの言語のページへのリンク
    .replace(/(<span class="langs">).*?(<\/span>)/g, (_, open: string, close: string) =>
      open + LANGS.filter((to) => to !== lang).map((to) => `<a href="${langPath(to, appPath)}" lang="${to}" hreflang="${to}">${LANG_NAMES[to]}</a>`).join(" ") + close);

  let rest = page.replaceAll(LANG_NAMES.ja, "");
  for (const [from, to] of skip) {
    const start = rest.indexOf(from);
    const end = rest.indexOf(to, start);
    if (start === -1 || end === -1) throw new Error(`アプリの訳の skip-from か skip-to が見つかりません: ${from}`);
    rest = rest.slice(0, start) + rest.slice(end);
  }
  // 訳のほうに書いた漢字 (日本語の数の名前など) は、わざと残したもの
  for (const kept of [...used].flatMap((ja) => entries.get(ja)![lang]).filter((text) => JAPANESE.test(text))) rest = rest.replaceAll(kept, "");
  const untranslated = rest.split("\n")
    .map((line) => line.replace(/^\s*\/\/.*|\/\*.*?\*\/|<!--.*?-->/g, ""))
    .filter((line) => JAPANESE.test(line));
  return { html: page, unused: [...entries.keys()].filter((ja) => !used.has(ja)), untranslated };
};

/** アプリの、その言語のページを作る */
export const appPage = (app: TranslatedApp, lang: TranslatedLang): AppPage =>
  translateApp(
    fs.readFileSync(path.resolve(`public/apps/${app}/index.html`), "utf8"),
    parseDictionary(fs.readFileSync(path.resolve(`src/i18n/apps/${app}.txt`), "utf8")),
    app,
    lang,
  );
