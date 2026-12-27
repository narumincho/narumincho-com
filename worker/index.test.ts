// Worker のいいね・転送・404・アクセスログのテスト。アセットと D1 は、使うところだけをまねたものに替える
import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import type worker from "./index.ts";

type Fetch = (typeof worker)["fetch"];
type Env = Parameters<Fetch>[1];

const ORIGIN = "https://narumincho.com";
const ARTICLE = "0123456789abcdef0123456789abcdef";
const OTHER = "ffffffffffffffffffffffffffffffff";
const UUID = "89abcdef-0123-4567-89ab-cdef01234567";

/** 失敗させたいアセットは、Response か、投げるエラーを返す関数にする */
type Asset = string | (() => Response);
const ASSETS: Record<string, Asset> = {
  "/like-targets.json": JSON.stringify([ARTICLE]),
  "/redirect-map.json": JSON.stringify({ [ARTICLE]: "/article/" }),
  "/article/": "<h1>記事</h1>",
  "/404.html": "ありません",
  "/en/404/": "Not here",
};

let version = 0;
/** 読み込んだ JSON は Worker のモジュールが覚えているので、テストごとに新しいモジュールで始める */
const start = async (changed: Record<string, Asset> = {}, options: { database?: boolean } = {}) => {
  const { default: fresh } = (await import(`./index.ts?test=${version++}`)) as { default: typeof worker };
  const assets = { ...ASSETS, ...changed };
  /** 読んだアセットのパス */
  const read: string[] = [];
  const likes = new Map<string, number>();
  const logs: unknown[][] = [];
  const DB: Env["DB"] = {
    prepare: (query) => ({
      bind: (...values) => ({
        first: async <T>() => {
          const [id, add] = values as [string, number | undefined];
          if (query.startsWith("INSERT INTO likes")) likes.set(id, (likes.get(id) ?? 0) + add!);
          return (likes.has(id) ? { count: likes.get(id) } : null) as T | null;
        },
        run: async () => logs.push(values),
      }),
      all: async <T>() => ({ results: [...likes].map(([id, count]) => ({ id, count })) as T[] }),
    }),
  };
  const env: Env = {
    ASSETS: {
      fetch: async (request) => {
        const { pathname } = new URL(request instanceof Request ? request.url : request);
        read.push(pathname);
        const asset = assets[pathname];
        if (asset === undefined) return new Response("", { status: 404 });
        return typeof asset === "string" ? new Response(asset, { headers: { "content-type": pathname.endsWith(".json") ? "application/json" : "text/html; charset=utf-8" } }) : asset();
      },
    },
    ...(options.database === false ? {} : { DB }),
  };
  const waiting: Promise<unknown>[] = [];
  const get = async (path: string, init?: RequestInit) => {
    const response = await fresh.fetch(new Request(ORIGIN + path, init), env, { waitUntil: (promise) => void waiting.push(promise) });
    await Promise.all(waiting);
    return response;
  };
  return { assets, get, likes, logs, count: (path: string) => read.filter((p) => p === path).length };
};

const failures: Record<string, () => Response> = {
  "つながらない": () => { throw new Error("つながりません"); },
  "503 が返る": () => new Response("", { status: 503 }),
  "JSON が途中で切れている": () => new Response("["),
};

// 失敗したときに出す記録は、テストの結果に混ぜない
const logged = mock.method(console, "error", () => {});
beforeEach(() => logged.mock.resetCalls());

for (const [name, fail] of Object.entries(failures)) {
  test(`いいねの対象の一覧を読めなくても (${name})、次のリクエストで読み直す`, async () => {
    const { assets, get, count } = await start({ "/like-targets.json": fail });
    assert.equal((await get(`/api/likes/${ARTICLE}`)).status, 503);
    assert.equal(logged.mock.callCount(), 1);
    assets["/like-targets.json"] = ASSETS["/like-targets.json"]!;
    assert.equal((await get(`/api/likes/${ARTICLE}`)).status, 200);
    assert.equal(count("/like-targets.json"), 2);
  });

  test(`転送先の表を読めなくても (${name})、次のリクエストで読み直す`, async () => {
    const { assets, get, count } = await start({ "/redirect-map.json": fail });
    assert.equal((await get(`/${ARTICLE}`)).status, 404);
    assert.equal(logged.mock.callCount(), 1);
    assets["/redirect-map.json"] = ASSETS["/redirect-map.json"]!;
    assert.equal((await get(`/${ARTICLE}`)).headers.get("location"), `${ORIGIN}/article/`);
    assert.equal(count("/redirect-map.json"), 2);
  });
}

test("読めた一覧と表は使い回す", async () => {
  const { get, count } = await start();
  for (let i = 0; i < 3; i++) {
    assert.equal((await get(`/api/likes/${ARTICLE}`)).status, 200);
    assert.equal((await get(`/${ARTICLE}`)).status, 301);
  }
  assert.equal(count("/like-targets.json"), 1);
  assert.equal(count("/redirect-map.json"), 1);
});

test("いいねを足して、数を返す", async () => {
  const { get } = await start();
  const read = async (path: string, init?: RequestInit) => (await get(path, init)).json();
  assert.deepEqual(await read(`/api/likes/${ARTICLE}`), { count: 0 });
  assert.deepEqual(await read(`/api/likes/${ARTICLE}`, { method: "POST", body: '{"add":3}' }), { count: 3 });
  assert.deepEqual(await read(`/api/likes/${ARTICLE}`, { method: "POST", body: '{"add":2}' }), { count: 5 });
  assert.deepEqual(await read(`/api/likes/${ARTICLE}`), { count: 5 });
  assert.deepEqual(await read("/api/likes/"), { [ARTICLE]: 5 });
});

test("いいねの、受け付けないリクエスト", async () => {
  const { get, likes } = await start();
  assert.equal((await get(`/api/likes/${OTHER}`)).status, 404);
  assert.equal((await get("/api/likes/abc")).status, 404);
  assert.equal((await get(`/api/likes/${ARTICLE}`, { method: "DELETE" })).status, 405);
  assert.equal((await get("/api/likes/", { method: "POST" })).status, 405);
  for (const body of ['{"add":0}', '{"add":101}', '{"add":1.5}', '{"add":"1"}', "{}", "null", "こわれた本文"]) {
    assert.equal((await get(`/api/likes/${ARTICLE}`, { method: "POST", body })).status, 400, body);
  }
  assert.equal(likes.size, 0);
});

test("D1 の無いプレビューでは、いいねだけが使えない", async () => {
  const { get } = await start({}, { database: false });
  assert.equal((await get(`/api/likes/${ARTICLE}`)).status, 503);
  assert.equal((await get("/article/")).status, 200);
});

const REDIRECTS: [from: string, to: string][] = [
  [`/${ARTICLE}`, "/article/"],
  [`/${encodeURIComponent("記事の題")}-${ARTICLE}`, "/article/"],
  ["/01234567-89ab-cdef-0123-456789abcdef", "/article/"],
  [`/${OTHER}?p=${ARTICLE}`, "/article/"],
  [`/en/articles/${ARTICLE}/`, "/en/article/"],
  ["/tags/Minecraft/", "/?tag=Minecraft#articles"],
  ["/eo/tags/Minecraft", "/eo/?tag=Minecraft#articles"],
  ["/desired_route/window.html", "/archive/2018/desired_route/window.html"],
  [`/minecraft/users/${UUID.replaceAll("-", "")}/`, `/minecraft/users/${UUID}/`],
];
for (const [from, to] of REDIRECTS) {
  test(`${from} を ${to} へ転送する`, async () => {
    const response = await (await start()).get(from);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("location"), ORIGIN + to);
  });
}

test("無いページは、その言語の 404 を返し、ブラウザに取っておかせない", async () => {
  const { get } = await start();
  for (const [path, text] of [["/nothing/", "ありません"], ["/en/nothing/", "Not here"], ["/%E0%A4%A", "ありません"]] as const) {
    const response = await get(path);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(await response.text(), text);
  }
});

test("アクセスログには、ページ・転送・404 だけを記録する", async () => {
  const { get, logs } = await start();
  await get("/article/?from=test");
  await get(`/${ARTICLE}`);
  await get("/nothing/");
  await get("/redirect-map.json");
  await get("/article/", { method: "POST" });
  await get(`/api/likes/${ARTICLE}`);
  assert.deepEqual(logs.map(([, method, path, query, status, location]) => [method, path, query, status, location]), [
    ["GET", "/article/", "?from=test", 200, null],
    ["GET", `/${ARTICLE}`, "", 301, `${ORIGIN}/article/`],
    ["GET", "/nothing/", "", 404, null],
  ]);
});
