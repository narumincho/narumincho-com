/**
 * ページへのリクエストを先に受ける Worker (画像などは wrangler.jsonc の run_worker_first で除いている)。
 *
 * - アクセスログ: ページ・転送・404 を D1 の access_logs に記録する (IP アドレスは保存しない)
 * - 静的アセットにあればそれを返し、無ければ昔のサイトや Notion の URL から今のページへ転送する
 *
 * - 2018 年のサイト: /desired_route/window.html → /archive/2018/desired_route/window.html
 * - タグのページ: /tags/<タグ>/ → トップの活動履歴を、そのタグで絞り込んだもの
 * - Notion: /<タイトル>-<ページID>, /<ページID>, ?p=<ページID>, /articles/<ページID>/ → 今のページ
 *   (ページ ID と URL の対応は astro build で /redirect-map.json に出力する)
 * - いいね: GET /api/likes/<ページID> で数を返し、POST で {"add": n} 足す (D1 に保存)。
 *   GET /api/likes/ は一覧用に、いいねのある全部の記事の数を {"<ページID>": 数} で返す
 */

/** この Worker で使う D1 の API だけを書いた型 */
interface D1Database {
  prepare(query: string): {
    bind(...values: unknown[]): { first<T>(): Promise<T | null>; run(): Promise<unknown> };
    all<T>(): Promise<{ results: T[] }>;
  };
}

interface Env {
  readonly ASSETS: { fetch(request: Request | URL | string): Promise<Response> };
  /** プルリクエストのプレビューには無い (wrangler.jsonc の previews) */
  readonly DB?: D1Database;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

/** Cloudflare がリクエストに付ける情報のうち、使うものだけ */
interface CfProperties {
  readonly country?: string;
}

/** 1 回のリクエストで足せるいいねの上限 (ボタンは連打をまとめて送る) */
const MAX_ADD = 100;

/**
 * ビルドで作った JSON を読む関数を作る。1 回読めたら、この Worker が動いているあいだ使い回す。
 * 読めなかったら undefined を返し、失敗は覚えずに次のリクエストで読み直す
 */
const assetJson = <T extends object>(path: string) => {
  let loaded: T | undefined;
  return async (env: Env, origin: string): Promise<T | undefined> => {
    if (loaded) return loaded;
    try {
      const response = await env.ASSETS.fetch(new URL(path, origin));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      loaded = (await response.json()) as T;
    } catch (error) {
      console.error(`${path} を読み込めませんでした`, error);
    }
    return loaded;
  };
};

/** いいねできるページ ID の一覧 */
const loadLikeTargets = assetJson<string[]>("/like-targets.json");
/** Notion のページ ID → 今のページの URL */
const loadRedirectMap = assetJson<Record<string, string>>("/redirect-map.json");

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const handleLikes = async (request: Request, url: URL, env: Env): Promise<Response> => {
  const db = env.DB;
  if (!db) return json({ error: "プレビューではいいねを使えません" }, 503);

  if (url.pathname === "/api/likes/") {
    if (request.method !== "GET") return new Response(null, { status: 405, headers: { allow: "GET" } });
    const { results } = await db.prepare("SELECT id, count FROM likes").all<{ id: string; count: number }>();
    return json(Object.fromEntries(results.map(({ id, count }) => [id, count])));
  }

  const id = url.pathname.match(/^\/api\/likes\/([0-9a-f]{32})$/)?.[1];
  if (!id) return json({ error: "not found" }, 404);
  const targets = await loadLikeTargets(env, url.origin);
  if (!targets) return json({ error: "いいねの対象を読み込めませんでした" }, 503);
  if (!targets.includes(id)) return json({ error: "not found" }, 404);

  if (request.method === "GET") {
    const row = await db.prepare("SELECT count FROM likes WHERE id = ?").bind(id).first<{ count: number }>();
    return json({ count: row?.count ?? 0 });
  }
  if (request.method === "POST") {
    // ページを閉じるときは sendBeacon で text/plain として届くので、本文はそのまま JSON として読む
    const body = (await request.json().catch(() => undefined)) as { add?: unknown } | undefined;
    const add = body?.add;
    if (typeof add !== "number" || !Number.isInteger(add) || add < 1 || add > MAX_ADD) {
      return json({ error: `add は 1 から ${MAX_ADD} の整数` }, 400);
    }
    const row = await db.prepare(
      "INSERT INTO likes (id, count) VALUES (?1, ?2) ON CONFLICT (id) DO UPDATE SET count = count + ?2 RETURNING count",
    )
      .bind(id, add)
      .first<{ count: number }>();
    return json({ count: row?.count ?? add });
  }
  return new Response(null, { status: 405, headers: { allow: "GET, POST" } });
};

/** 前にあったタグのページ */
const TAG_PAGE = /^\/tags\/([^/]+)\/?$/;
const ARCHIVE_2018 = /^\/(?:desired_route|npime|image|script)\/|^\/style\.css$/;
const NOTION_ID = /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/gi;

/** %E0%A4%A のように途中で切れた文字があって読めない URL は、元の文字のまま扱う */
const decodePath = (pathname: string): string => {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
};

/** 英語とエスペラント語のページの URL の先頭 (/en, /eo)。日本語のページは空文字 */
const langPrefix = (pathname: string): string => pathname.match(/^\/(?:en|eo)(?=\/|$)/)?.[0] ?? "";

const resolve = async (url: URL, env: Env): Promise<string | undefined> => {
  const path = decodePath(url.pathname);
  if (ARCHIVE_2018.test(path)) return `/archive/2018${path}`;
  const lang = langPrefix(path);
  const tag = path.slice(lang.length).match(TAG_PAGE)?.[1];
  if (tag) return `${lang}/?tag=${encodeURIComponent(tag)}#articles`;

  const ids = [
    ...(url.searchParams.get("p")?.match(NOTION_ID) ?? []),
    ...(path.match(NOTION_ID) ?? []).reverse(),
  ].map((id) => id.replace(/-/g, "").toLowerCase());
  if (ids.length === 0) return undefined;
  const map = (await loadRedirectMap(env, url.origin)) ?? {};
  for (const id of ids) {
    const target = map[id];
    if (target) return `${lang}${target}`;
  }
  // Minecraft の UUID をハイフンなしで書いた URL
  const uuid = path.slice(lang.length).match(/^\/minecraft\/users\/([0-9a-f]{32})\/?$/i)?.[1]?.toLowerCase();
  if (uuid) return `${lang}/minecraft/users/${uuid.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")}/`;
  return undefined;
};

/** ページ (HTML)・転送・404 だけ記録する。CSS や JSON などは記録しない */
const shouldLog = (request: Request, response: Response): boolean =>
  (request.method === "GET" || request.method === "HEAD") &&
  (response.status === 404 ||
    (response.status >= 300 && response.status < 400) ||
    (response.headers.get("content-type") ?? "").startsWith("text/html"));

/** 長すぎる値で D1 を圧迫しないように切る */
const clip = (value: string | null, max = 1000): string | null => (value === null ? null : value.slice(0, max));

const logAccess = (request: Request, url: URL, response: Response, db: D1Database): Promise<unknown> =>
  db.prepare(
    "INSERT INTO access_logs (time, method, path, query, status, location, referrer, user_agent, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      new Date().toISOString(),
      request.method,
      clip(url.pathname),
      clip(url.search),
      response.status,
      clip(response.headers.get("location")),
      clip(request.headers.get("referer")),
      clip(request.headers.get("user-agent")),
      (request as Request & { cf?: CfProperties }).cf?.country ?? null,
    )
    .run()
    .catch((error: unknown) => console.error("アクセスログを保存できませんでした", error));

const route = async (request: Request, url: URL, env: Env): Promise<Response> => {
  const asset = await env.ASSETS.fetch(request);
  if (asset.status !== 404) return asset;

  const target = await resolve(url, env);
  if (target && target !== url.pathname) {
    return Response.redirect(new URL(target, url.origin).toString(), 301);
  }
  const lang = langPrefix(url.pathname);
  const notFound = await env.ASSETS.fetch(new URL(lang ? `${lang}/404/` : "/404.html", url.origin));
  return new Response(notFound.ok ? notFound.body : "Not Found", {
    status: 404,
    // /_astro/ と /fonts/ のファイルは、公開の直後だけ無いことがあるので、無かったことをブラウザに覚えさせない
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
};

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/likes/")) return handleLikes(request, url, env);
    const response = await route(request, url, env);
    // 記録はレスポンスを返したあとに行う (表示を遅くしない)
    if (env.DB && shouldLog(request, response)) ctx.waitUntil(logAccess(request, url, response, env.DB));
    return response;
  },
};
