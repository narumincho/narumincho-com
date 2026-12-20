// @ts-check
import { defineConfig } from "astro/config";
import fs from "node:fs";
import path from "node:path";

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

// https://astro.build/config
export default defineConfig({
  site: "https://narumincho.com",
  vite: {
    plugins: [publicHtmlResolve()],
  },
});
