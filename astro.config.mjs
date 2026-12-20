// @ts-check
import { satteri } from "@astrojs/markdown-satteri";
import { defineConfig } from "astro/config";
import fs from "node:fs";
import path from "node:path";
import { responsiveImage } from "./src/lib/thumbs.mjs";

/**
 * 開発サーバーでも Cloudflare Workers Static Assets と同じように
 * public/ の静的 HTML を解決する (/foo/ → /foo/index.html, /foo → /foo.html)。
 * Astro の開発サーバーは public/ の中の HTML にこの解決をしないため、
 * public/archive/ の過去のサイトが 404 になってしまう
 * @returns {import("vite").Plugin}
 */
const publicHtmlResolve = () => ({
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
 * @type {import("satteri").HastPluginDefinition}
 */
const responsiveImagesPlugin = {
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
 * (URL は src/lib/entries.ts の minecraftUserPath と minecraftAvatar に合わせる)
 * @type {import("satteri").HastPluginDefinition}
 */
const minecraftUserLinksPlugin = {
  name: "minecraft-user-links",
  raw(node) {
    if (!node.value.includes('href="/minecraft/users/')) return;
    const value = node.value.replace(
      /<a href="\/minecraft\/users\/([0-9a-f-]{36})\/">/g,
      (_, uuid) =>
        `<a class="mc-user-link" href="/minecraft/users/${uuid}/"><img class="mc-user-link-head" src="https://mc-heads.net/avatar/${uuid}/32" alt="" width="18" height="18" loading="lazy" decoding="async">`,
    );
    if (value !== node.value) return { ...node, value };
  },
};

// https://astro.build/config
export default defineConfig({
  site: "https://narumincho.com",
  vite: {
    plugins: [publicHtmlResolve()],
  },
  markdown: {
    processor: satteri({ hastPlugins: [responsiveImagesPlugin, minecraftUserLinksPlugin] }),
  },
});
