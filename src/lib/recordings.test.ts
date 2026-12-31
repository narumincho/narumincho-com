import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { checkDownload, checkFile, checkRemote, keyOf, measureFile, multipartEtag, numberOf, readList, readUrls, saveRemote, writeList } from "./recordings.ts";

const MIB = 1024 * 1024;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recordings-"));
const write = (name: string, data: Buffer) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, data);
  return file;
};
const md5 = (data: Buffer) => crypto.createHash("md5").update(data).digest();

const original = Buffer.alloc(11 * MIB, "もとの録画");
/** 大きさは同じで、1 バイトだけ違う */
const flipped = Buffer.from(original);
flipped[7 * MIB] = (flipped[7 * MIB] ?? 0) ^ 1;
const originalFile = write("original.zip", original);
const flippedFile = write("flipped.zip", flipped);
const missingFile = path.join(dir, "missing.zip");

/** R2 の代わりに、中身と ETag を返すサーバー */
const objects: Record<string, { body: Buffer; etag?: string }> = {
  "/same.zip": { body: original, etag: `"${md5(original).toString("hex")}"` },
  "/flipped.zip": { body: flipped, etag: `"${md5(flipped).toString("hex")}"` },
  "/short.zip": { body: original.subarray(1), etag: `"${md5(original.subarray(1)).toString("hex")}"` },
  "/wrong-etag.zip": { body: flipped, etag: `"${md5(original).toString("hex")}"` },
  "/no-etag.zip": { body: original },
  // 8 MiB と 3 MiB に分けたもの
  "/parts.zip": { body: original, etag: `"${md5(Buffer.concat([md5(original.subarray(0, 8 * MIB)), md5(original.subarray(8 * MIB))])).toString("hex")}-2"` },
  "/flipped-parts.zip": { body: flipped, etag: `"${md5(Buffer.concat([md5(flipped.subarray(0, 8 * MIB)), md5(flipped.subarray(8 * MIB))])).toString("hex")}-2"` },
};
const requests: string[] = [];
const server = http.createServer((request, response) => {
  requests.push(`${request.method} ${request.url}`);
  const object = objects[request.url ?? ""];
  if (!object) {
    response.writeHead(request.url === "/broken.zip" ? 500 : 404).end();
    return;
  }
  response.writeHead(200, { "content-length": object.body.length, ...(object.etag ? { etag: object.etag } : {}) });
  response.end(request.method === "HEAD" ? undefined : object.body);
});
let base = "";
before(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (address === null || typeof address === "string") assert.fail("ポートの番号が分かりません");
  base = `http://127.0.0.1:${address.port}`;
});
after(() => {
  server.close();
  fs.rmSync(dir, { recursive: true });
});

test("手元の録画を一覧と比べる", async () => {
  const entry = await measureFile(originalFile);
  assert.deepEqual(entry, { bytes: original.length, sha256: crypto.createHash("sha256").update(original).digest("hex"), md5: md5(original).toString("hex") });
  assert.equal((await checkFile(originalFile, entry)).status, "ok");
  assert.equal((await checkFile(flippedFile, entry)).status, "changed");
  assert.equal((await checkFile(missingFile, entry)).status, "missing");
  assert.equal((await checkFile(originalFile, undefined)).status, "unlisted");
});

test("R2 の録画を、ダウンロードせずに一覧と比べる", async () => {
  const entry = await measureFile(originalFile);
  const status = async (name: string, file = missingFile) => (await checkRemote(`${base}/${name}.zip`, entry, file)).status;
  requests.length = 0;
  assert.equal(await status("same"), "ok");
  assert.equal(await status("flipped"), "changed");
  assert.equal(await status("short"), "changed");
  assert.equal(await status("nothing"), "missing");
  assert.equal(await status("no-etag"), "unknown");
  assert.equal(await status("broken"), "unknown");
  assert.equal((await checkRemote(`${base}/same.zip`, undefined, missingFile)).status, "unlisted");
  assert.ok(requests.every((request) => request.startsWith("HEAD ")));
});

test("分けてアップロードした録画は、手元の録画から同じ ETag を作れたときだけ、同じとする", async () => {
  const entry = await measureFile(originalFile);
  const check = (name: string, file: string) => checkRemote(`${base}/${name}.zip`, entry, file);
  assert.equal(`"${await multipartEtag(originalFile, 8 * MIB)}"`, objects["/parts.zip"]?.etag);
  assert.equal((await check("parts", originalFile)).status, "ok");
  assert.equal((await check("parts", missingFile)).status, "unknown");
  assert.equal((await check("parts", flippedFile)).status, "unknown");
  assert.equal((await check("flipped-parts", originalFile)).status, "unknown");
});

test("R2 の録画をダウンロードして一覧と比べる", async () => {
  const entry = await measureFile(originalFile);
  const status = async (name: string) => (await checkDownload(`${base}/${name}.zip`, entry)).status;
  assert.equal(await status("parts"), "ok");
  assert.equal(await status("flipped-parts"), "changed");
  assert.equal(await status("nothing"), "missing");
  assert.equal(await status("broken"), "unknown");
});

test("R2 の録画を保存する。手元にあるものは上書きせず、違うものは残さない", async () => {
  const entry = await measureFile(originalFile);
  const folder = path.join(dir, "save");
  const save = async (name: string, to: string, expected: typeof entry | undefined) => (await saveRemote(`${base}/${name}.zip`, expected, path.join(folder, to))).status;
  assert.equal(await save("same", "a.zip", entry), "saved");
  assert.ok(fs.readFileSync(path.join(folder, "a.zip")).equals(original));
  assert.equal(await save("same", "a.zip", entry), "ok");
  assert.equal(await save("same", "b.zip", undefined), "saved");
  assert.equal(await save("flipped", "c.zip", entry), "changed");
  assert.equal(await save("wrong-etag", "c.zip", undefined), "changed");
  assert.equal(await save("nothing", "c.zip", entry), "missing");
  assert.equal(await save("broken", "c.zip", entry), "unknown");
  fs.writeFileSync(path.join(folder, "d.zip"), "手元の録画");
  assert.equal(await save("same", "d.zip", entry), "changed");
  assert.equal(fs.readFileSync(path.join(folder, "d.zip"), "utf8"), "手元の録画");
  assert.deepEqual(fs.readdirSync(folder).sort(), ["a.zip", "b.zip", "d.zip"]);
});

test("一覧は回の順に書き、無ければ undefined", () => {
  const file = path.join(dir, "recordings.json");
  assert.equal(readList(file), undefined);
  const entry = { bytes: 1, sha256: "a", md5: "b" };
  writeList({ [keyOf(12)]: entry, [keyOf(3)]: entry }, file);
  assert.deepEqual(Object.keys(readList(file) ?? {}), ["flashback/kakure-oni-03.zip", "flashback/kakure-oni-12.zip"]);
});

test("記事に書いた録画の URL は、どれも回と合っている", () => {
  const urls = readUrls();
  assert.ok(urls.size >= 48);
  for (const [no, url] of urls) assert.ok(url.endsWith(`/${keyOf(no)}`), `第${no}回の URL が ${url} です`);
  assert.equal(numberOf("flashback/kakure-oni-07.zip"), 7);
  assert.equal(numberOf("flashback/kakure-oni-7.zip"), undefined);
  assert.equal(numberOf("flashback/.DS_Store"), undefined);
  assert.equal(keyOf("domino-map-art-2025"), "flashback/domino-map-art-2025.zip");
});
