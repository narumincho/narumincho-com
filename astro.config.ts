import { satteri } from "@astrojs/markdown-satteri";
import type { AstroIntegration } from "astro";
import { defineConfig } from "astro/config";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as pagefind from "pagefind";
import type { HastPluginDefinition } from "satteri";
import type { Plugin } from "vite";
import { LANGS } from "./src/i18n/lang.ts";
import { DEAD_LINK_CLASS, isDeadLink } from "./src/lib/dead-links.ts";
import { FIGURE_NAMES, labyrinthFigure } from "./src/lib/labyrinth-figures.ts";
import { linkIcon } from "./src/lib/link-icons.ts";
import { minecraftAvatar } from "./src/lib/minecraft-skins.ts";
import { prismarineMap } from "./src/lib/prismarine-map.ts";
import { responsiveImage } from "./src/lib/thumbs.ts";

/**
 * 開発サーバーでも Cloudflare Workers Static Assets と同じように
 * public/ の静的 HTML を解決する (/foo/ → /foo/index.html, /foo → /foo.html)。
 * Astro の開発サーバーは public/ の中の HTML にこの解決をしないため、
 * public/archive/ の過去のサイトが 404 になってしまう
 */
const publicHtmlResolve = (): Plugin => ({
  name: "public-html-resolve",
  configureServer(server) {
    const publicDir = path.resolve("public");
    server.middlewares.use((req, _res, next) => {
      const [pathname, query] = (req.url ?? "").split("?");
      let decoded;
      try {
        decoded = decodeURIComponent(pathname);
      } catch {
        return next();
      }
      if (path.extname(decoded) !== "" && !decoded.endsWith("/")) return next();
      const candidates = decoded.endsWith("/")
        ? [`${decoded}index.html`]
        : [`${decoded}.html`, `${decoded}/index.html`];
      for (const candidate of candidates) {
        const file = path.join(publicDir, candidate);
        if (file.startsWith(publicDir + path.sep) && fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
          req.url = encodeURI(candidate) + (query ? `?${query}` : "");
          break;
        }
      }
      next();
    });
  },
});

/**
 * 記事の Markdown の中の画像に、縮小画像の srcset と幅・高さを付ける。
 * Notion から移植した記事の画像は HTML のまま書かれていて、Sätteri では
 * raw ノード (HTML の文字列) として渡されるので、文字列の中の <img> を書き換える
 */
const responsiveImagesPlugin: HastPluginDefinition = {
  name: "responsive-images",
  raw(node) {
    if (!node.value.includes("<img")) return;
    const value = node.value.replace(
      /(class="gallery-card">)?<img src="([^"]+)"([^>]*)>/g,
      (whole, galleryCard = "", src, attrs) => {
        if (attrs.includes("srcset=")) return whole;
        const img = responsiveImage(src);
        if (!img.srcset) return whole;
        const sizes = galleryCard
          ? "(min-width: 800px) 240px, 45vw"
          : "(min-width: 800px) 760px, calc(100vw - 40px)";
        const size = attrs.includes("width=") ? "" : ` width="${img.width}" height="${img.height}"`;
        return `${galleryCard}<img src="${src}" srcset="${img.srcset}" sizes="${sizes}"${size}${attrs}>`;
      },
    );
    if (value !== node.value) return { ...node, value };
  },
};

/**
 * 記事の Markdown の中の Minecraft のユーザーへのリンクに、プレイヤーヘッドを付ける
 * (URL は src/lib/entries.ts の minecraftUserPath に合わせる)
 */
const minecraftUserLinksPlugin: HastPluginDefinition = {
  name: "minecraft-user-links",
  raw(node) {
    if (!node.value.includes("/minecraft/users/")) return;
    const value = node.value.replace(
      /<a href="((?:\/en|\/eo)?\/minecraft\/users\/([0-9a-f-]{36})\/)">/g,
      (_, href, uuid) =>
        `<a class="mc-user-link" href="${href}"><img class="mc-user-link-head" src="${minecraftAvatar(uuid)}" alt="" width="18" height="18" loading="lazy" decoding="async">`,
    );
    if (value !== node.value) return { ...node, value };
  },
};

/**
 * 記事の Markdown の中のリンクカードに、リンク先のサイトのアイコンを付ける
 * (アイコンは npm run link-icons で取得したもの。無いサイトのカードはそのまま)。
 * また、<a> の中の URL や www. で始まるサイト名は Markdown の自動リンクになり、
 * リンクの中にリンクは置けず外のリンク (カード) がそこで切れてしまうので、ただの文字に戻す
 */
const linkCardsPlugin: HastPluginDefinition = {
  name: "link-cards",
  raw(node) {
    if (!node.value.includes('class="link-card" href="http')) return;
    const value = node.value.replace(/<a class="link-card" href="https?:\/\/([^/"?#]+)[^"]*">/g, (tag, host) => {
      const icon = linkIcon(host);
      return icon ? `${tag}<img class="link-card-icon" src="${icon}" alt="" width="16" height="16" loading="lazy" decoding="async">` : tag;
    });
    if (value !== node.value) return { ...node, value };
  },
  element: {
    filter: ["a"],
    visit(node, ctx) {
      // HTML で書いた <a> と </a> は、自動リンクと同じ階層に raw ノードとして並んでいる
      const before = ctx.parent(node).children.slice(0, ctx.indexOf(node));
      const tag = before.findLast((sibling) => sibling.type === "raw" && /^<\/?a[\s>]/.test(sibling.value));
      if (tag?.type === "raw" && tag.value.startsWith("<a")) {
        return { type: "text", value: ctx.textContent(node) };
      }
    },
  },
};

/**
 * 記事の Markdown の中のリンク切れのリンクに、「リンク切れ」と表示するためのクラスを付ける
 * (リンク切れの一覧は npm run dead-links で調べたもの)
 */
const deadLinksPlugin: HastPluginDefinition = {
  name: "dead-links",
  raw(node) {
    if (!node.value.includes("<a ")) return;
    const value = node.value.replace(
      /<a (?:class="([^"]*)" )?href="(https?:[^"]+)"/g,
      (tag, className = "", href) =>
        isDeadLink(href.replace(/&amp;/g, "&")) ? `<a class="${`${className} ${DEAD_LINK_CLASS}`.trim()}" href="${href}"` : tag,
    );
    if (value !== node.value) return { ...node, value };
  },
  element: {
    filter: ["a"],
    visit(node, ctx) {
      if (isDeadLink(String(node.properties.href))) ctx.setProperty(node, "className", [DEAD_LINK_CLASS]);
    },
  },
};

/** 巨大迷宮のヒントの記事の <div data-prismarine-map="<言語>"></div> を、プリズマリンの迷宮の地図に置き換える */
const prismarineMapPlugin: HastPluginDefinition = {
  // Astro は変わっていない記事の HTML を使い回すが、プラグインの名前が変われば作り直すので、地図の中身から決める
  name: `prismarine-map-${createHash("sha256").update(prismarineMap("ja")).digest("hex").slice(0, 8)}`,
  raw(node) {
    if (!node.value.includes("data-prismarine-map")) return;
    return { ...node, value: node.value.replace(/<div data-prismarine-map="(\w+)"><\/div>/g, (_, lang) => prismarineMap(lang)) };
  },
};

/** 巨大迷宮のヒントの記事の <div data-labyrinth-figure="<図の名前>" data-lang="<言語>"></div> を、図に置き換える */
const labyrinthFigurePlugin: HastPluginDefinition = {
  name: `labyrinth-figure-${createHash("sha256").update(FIGURE_NAMES.flatMap((name) => LANGS.map((lang) => labyrinthFigure(name, lang))).join("")).digest("hex").slice(0, 8)}`,
  raw(node) {
    if (!node.value.includes("data-labyrinth-figure")) return;
    return { ...node, value: node.value.replace(/<div data-labyrinth-figure="([\w-]+)" data-lang="(\w+)"><\/div>/g, (_, name, lang) => labyrinthFigure(name, lang)) };
  },
};

// https://astro.build/config
/**
 * ビルドした全ページと、public/apps/ のアプリの URL を dist/sitemap.xml に書き出す (public/robots.txt から指している)。
 * public/ に置いた過去のサイトは含めない
 */
const sitemap = (): AstroIntegration => {
  let site: string | undefined;
  return {
    name: "sitemap",
    hooks: {
      "astro:config:done": ({ config }) => {
        site = config.site;
      },
      "astro:build:done": ({ dir, pages, logger }) => {
        const apps = fs.readdirSync("public/apps").filter((name) => fs.existsSync(`public/apps/${name}/index.html`));
        const urls = [...pages.map(({ pathname }) => pathname), ...apps.map((name) => `apps/${name}/`)]
          .filter((pathname) => !/^(?:(?:en|eo)\/)?404\/?$/.test(pathname))
          .sort()
          .map((pathname) => new URL(pathname, site).href.replaceAll("&", "&amp;"));
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `<url><loc>${url}</loc></url>`).join("\n")}\n</urlset>\n`;
        fs.writeFileSync(new URL("sitemap.xml", dir), xml);
        logger.info(`${urls.length} ページ`);
      },
    },
  };
};

/**
 * サイト内検索 (src/components/SiteSearch.astro) の索引を dist/pagefind/ に作る。
 * data-pagefind-body を付けたところだけが対象で、<html lang> ごとに索引が分かれる
 */
const searchIndex = (): AstroIntegration => ({
  name: "search-index",
  hooks: {
    "astro:build:done": async ({ dir, logger }) => {
      const check = (errors: ReadonlyArray<string>) => {
        if (errors.length > 0) throw new Error(`検索の索引を作れませんでした: ${errors.join(", ")}`);
      };
      // リンクカードの、ほかのサイトの説明文では見つからないようにする。日付やボタンなど、結果に出しても役に立たないものも除く
      const created = await pagefind.createIndex({
        excludeSelectors: [".link-card-desc", ".link-card-url", ".article-parent", ".article-header-icon", ".article-meta", ".btn", ".ko-eyebrow", ".mc-maps", ".mc-user-links", ".mc-user-ids"],
      });
      check(created.errors);
      const index = created.index;
      if (!index) throw new Error("検索の索引を作れませんでした");
      const added = await index.addDirectory({ path: fileURLToPath(dir) });
      check(added.errors);
      check((await index.writeFiles({ outputPath: fileURLToPath(new URL("pagefind/", dir)) })).errors);
      await pagefind.close();
      logger.info(`${added.page_count} ページ`);
    },
  },
});

export default defineConfig({
  site: "https://narumincho.com",
  // 地上絵 No.56 (はじまりはじまり) は、隣のめでたしめでたしと合わせて No.55 の 1 ページにした
  redirects: Object.fromEntries(["", "/en", "/eo"].map((lang) => [`${lang}/map-art/56`, `${lang}/map-art/55/`])),
  integrations: [sitemap(), searchIndex()],
  vite: {
    plugins: [publicHtmlResolve()],
  },
  markdown: {
    // ```book は、Minecraft の本の 1 ページ (src/styles/article.css)
    syntaxHighlight: { type: "shiki", excludeLangs: ["math", "book"] },
    processor: satteri({ hastPlugins: [responsiveImagesPlugin, minecraftUserLinksPlugin, linkCardsPlugin, deadLinksPlugin, prismarineMapPlugin, labyrinthFigurePlugin] }),
  },
});
