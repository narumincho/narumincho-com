/**
 * 静的アセットに無いパスにだけ呼ばれる Worker。
 * 昔のサイトや Notion の URL から、今のページへ転送する
 *
 * - 2018 年のサイト: /desired_route/window.html → /archive/2018/desired_route/window.html
 * - Notion: /<タイトル>-<ページID>, /<ページID>, ?p=<ページID>, /articles/<ページID>/ → 今のページ
 *   (ページ ID と URL の対応は astro build で /redirect-map.json に出力する)
 */

interface Env {
  readonly ASSETS: { fetch(request: Request | URL | string): Promise<Response> };
}

const ARCHIVE_2018 = /^\/(?:desired_route|npime|image|script)\/|^\/style\.css$/;
const NOTION_ID = /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/gi;

let redirectMap: Promise<Record<string, string>> | undefined;

const loadRedirectMap = (env: Env, origin: string): Promise<Record<string, string>> => {
  redirectMap ??= env.ASSETS.fetch(new URL("/redirect-map.json", origin)).then((r) =>
    r.ok ? (r.json() as Promise<Record<string, string>>) : {},
  );
  return redirectMap;
};

const resolve = async (url: URL, env: Env): Promise<string | undefined> => {
  const path = decodeURIComponent(url.pathname);
  if (ARCHIVE_2018.test(path)) return `/archive/2018${path}`;

  const ids = [
    ...(url.searchParams.get("p")?.match(NOTION_ID) ?? []),
    ...(path.match(NOTION_ID) ?? []).reverse(),
  ].map((id) => id.replace(/-/g, "").toLowerCase());
  if (ids.length === 0) return undefined;
  const map = await loadRedirectMap(env, url.origin);
  for (const id of ids) {
    const target = map[id];
    if (target) return target;
  }
  // Minecraft の UUID をハイフンなしで書いた URL
  const uuid = path.match(/^\/minecraft\/users\/([0-9a-f]{32})\/?$/i)?.[1]?.toLowerCase();
  if (uuid) return `/minecraft/users/${uuid.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")}/`;
  return undefined;
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const target = await resolve(url, env);
    if (target && target !== url.pathname) {
      return Response.redirect(new URL(target, url.origin).toString(), 301);
    }
    const notFound = await env.ASSETS.fetch(new URL("/404.html", url.origin));
    return new Response(notFound.ok ? notFound.body : "Not Found", {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  },
};
